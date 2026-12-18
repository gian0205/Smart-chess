# -*- coding: utf-8 -*-
"""Materiais procedurais, bake para atlas e materiais de exportação (glTF).

Fluxo: mapas da malha (oclusão e quinas) -> materiais procedurais que usam esses mapas ->
bake de cor, rugosidade, metal e normal -> textura ORM -> materiais com as texturas prontas.
"""
import math
import os
import time

import bpy
import numpy as np

BRANCO = (1.0, 1.0, 1.0)


def _s(colecao, ident):
    return next(s for s in colecao if s.identifier == ident)


class Grafo:
    """Atalhos para montar uma árvore de nós."""

    def __init__(self, nome):
        self.mat = bpy.data.materials.get(nome) or bpy.data.materials.new(nome)
        if not self.mat.node_tree:
            self.mat.use_nodes = True
        self.nt = self.mat.node_tree
        self.nt.nodes.clear()
        self.mat.use_backface_culling = True  # no glTF: material de uma face só
        self.n = 0

    def no(self, tipo, **props):
        n = self.nt.nodes.new(tipo)
        for k, v in props.items():
            setattr(n, k, v)
        n.location = (self.n % 12 * 190, -(self.n // 12) * 280)
        self.n += 1
        return n

    def liga(self, entrada, valor):
        if valor is None:
            return
        if isinstance(valor, bpy.types.NodeSocket):
            self.nt.links.new(valor, entrada)
            return
        alvo = entrada.default_value
        if isinstance(valor, (int, float)):
            entrada.default_value = valor if isinstance(alvo, float) else ((valor,) * 3 + (1.0,))[:len(alvo)]
        else:
            v = tuple(valor)
            entrada.default_value = (v + (1.0,))[:len(alvo)] if len(v) < len(alvo) else v[:len(alvo)]

    def f(self, op, a, b=None, c=None, limita=False):
        n = self.no('ShaderNodeMath', operation=op, use_clamp=limita)
        for i, v in enumerate((a, b, c)):
            self.liga(n.inputs[i], v)
        return n.outputs[0]

    def soma(self, a, b):
        return self.f('ADD', a, b)

    def vezes(self, a, b):
        return self.f('MULTIPLY', a, b)

    def lin(self, x, k, c=0.0):
        """x * k + c"""
        return self.f('MULTIPLY_ADD', x, k, c)

    def rampa(self, x, a0, a1, b0=0.0, b1=1.0, suave=True):
        n = self.no('ShaderNodeMapRange', clamp=True, interpolation_type='SMOOTHSTEP' if suave else 'LINEAR')
        self.liga(n.inputs[0], x)
        for i, v in enumerate((a0, a1, b0, b1)):
            n.inputs[i + 1].default_value = v
        return n.outputs[0]

    def mist(self, fator, a, b, modo='MIX'):
        n = self.no('ShaderNodeMix', data_type='RGBA', blend_type=modo)
        self.liga(_s(n.inputs, 'Factor_Float'), fator)
        self.liga(_s(n.inputs, 'A_Color'), a)
        self.liga(_s(n.inputs, 'B_Color'), b)
        return _s(n.outputs, 'Result_Color')

    def vec(self, op, a, b=None, escala=None):
        n = self.no('ShaderNodeVectorMath', operation=op)
        self.liga(n.inputs[0], a)
        self.liga(n.inputs[1], b)
        self.liga(n.inputs[3], escala)
        return n.outputs[1] if op in ('DOT_PRODUCT', 'LENGTH', 'DISTANCE') else n.outputs[0]

    def ruido(self, vetor, escala, detalhe=2.0, rug=0.5, cor=False):
        n = self.no('ShaderNodeTexNoise')
        self.liga(n.inputs['Vector'], vetor)
        n.inputs['Scale'].default_value = escala
        n.inputs['Detail'].default_value = detalhe
        n.inputs['Roughness'].default_value = rug
        return n.outputs[1 if cor else 0]

    def voronoi(self, vetor, escala, tipo='DISTANCE_TO_EDGE', suave=None):
        n = self.no('ShaderNodeTexVoronoi', feature=tipo)
        self.liga(n.inputs['Vector'], vetor)
        n.inputs['Scale'].default_value = escala
        if suave is not None:
            n.inputs['Smoothness'].default_value = suave
        return n.outputs['Distance']

    def imagem(self, img, cubica=False):
        n = self.no('ShaderNodeTexImage', image=img, interpolation='Cubic' if cubica else 'Linear')
        return n.outputs[0]

    def fecha(self, cor, rug, metal, altura=None, relevo=0.3, distancia=0.01):
        """Principled + saída, mais o que o bake precisa: nó-alvo e emissão do valor de metal."""
        p = self.no('ShaderNodeBsdfPrincipled')
        p.name = 'x_principled'
        self.liga(p.inputs['Base Color'], cor)
        self.liga(p.inputs['Roughness'], rug)
        self.liga(p.inputs['Metallic'], metal)
        if altura is not None:
            b = self.no('ShaderNodeBump')
            b.inputs['Strength'].default_value = relevo
            b.inputs['Distance'].default_value = distancia
            self.liga(b.inputs['Height'], altura)
            self.liga(p.inputs['Normal'], b.outputs[0])
        # No bake, a cor e o metal saem por emissão (o passe difuso de um metal é preto).
        for nome, valor in (('x_emite_cor', cor), ('x_emite_metal', metal)):
            e = self.no('ShaderNodeEmission')
            e.name = nome
            self.liga(e.inputs[0], valor)
        s = self.no('ShaderNodeOutputMaterial')
        s.name = 'x_saida'
        self.nt.links.new(p.outputs[0], s.inputs[0])
        return self.mat


def pedra(nome, img_ao, img_borda, cor=(0.74, 0.74, 0.74), sujeira=(0.86, 0.74, 0.62), desgaste=0.13, cinza=None,
          rach=6.5, grao=55.0, relevo=0.4):
    """Pedra/osso gasto: manchas, grão, rachaduras, sujeira nas cavidades e quinas lascadas."""
    g = Grafo(nome)
    co = g.no('ShaderNodeTexCoord').outputs['Object']
    ao, borda = g.imagem(img_ao), g.imagem(img_borda)
    grande = g.ruido(co, 3.5, 3.0)
    medio = g.ruido(co, 16.0, 4.0)
    fino = g.ruido(co, grao, 2.0)
    torto = g.vec('ADD', co, g.vec('SCALE', g.vec('SUBTRACT', g.ruido(co, 4.0, 2.0, cor=True), (0.5, 0.5, 0.5)), escala=0.3))
    fenda = g.vezes(g.rampa(g.voronoi(torto, rach), 0.0, 0.035, 1.0, 0.0), g.rampa(g.ruido(co, 1.7, 2.0), 0.46, 0.60))
    cav = g.vezes(g.rampa(ao, 0.45, 0.9, 1.0, 0.0), g.lin(medio, 0.5, 0.6))
    quina = g.vezes(g.vezes(borda, g.rampa(ao, 0.7, 0.92)), g.rampa(medio, 0.3, 0.62, 0.25, 1.0))
    v = g.soma(g.lin(grande, 0.18, 0.91), g.lin(fino, 0.08, -0.04))
    v = g.vezes(v, g.lin(cav, -0.5, 1.0))
    v = g.vezes(v, g.lin(fenda, -0.55, 1.0))
    v = g.soma(v, g.vezes(quina, desgaste))
    tom = g.vec('SCALE', g.mist(cav, cor, g.mist(1.0, cor, sujeira, 'MULTIPLY')), escala=v)
    rug = g.soma(g.lin(grande, 0.2, 0.42), g.lin(cav, 0.32, 0.0))
    rug = g.soma(rug, g.lin(fenda, 0.3, 0.0))
    rug = g.soma(rug, g.lin(quina, -0.15, 0.0))
    if cinza is not None:
        # Cinza pousada nas faces viradas para cima.
        nz = g.no('ShaderNodeSeparateXYZ')
        g.liga(nz.inputs[0], g.no('ShaderNodeNewGeometry').outputs['Normal'])
        po = g.vezes(g.vezes(g.rampa(nz.outputs[2], 0.6, 0.98), g.rampa(g.ruido(co, 2.6, 4.0), 0.36, 0.62)), 0.6)
        tom = g.mist(po, tom, cinza)
        rug = g.soma(rug, g.lin(po, 0.25, 0.0))
    rug = g.rampa(rug, 0.2, 0.97, 0.2, 0.97, suave=False)
    lasca = g.vezes(quina, g.rampa(g.ruido(co, 28.0, 2.0), 0.42, 0.6))
    alt = g.soma(g.lin(fenda, -1.0, 0.0), g.lin(fino, 0.10, -0.05))
    alt = g.soma(alt, g.lin(medio, 0.30, -0.15))
    alt = g.soma(alt, g.lin(lasca, -0.45, 0.0))
    return g.fecha(tom, rug, 0.0, alt, relevo, 0.012)


def metal(nome, img_ao, img_borda, cor=(0.78, 0.78, 0.78), patina=None, martelo=38.0, relevo=0.3):
    """Metal forjado: batido a martelo, manchado, fuligem nas cavidades e quinas polidas pelo uso."""
    g = Grafo(nome)
    co = g.no('ShaderNodeTexCoord').outputs['Object']
    ao, borda = g.imagem(img_ao), g.imagem(img_borda)
    mancha = g.rampa(g.ruido(co, 9.0, 4.0), 0.42, 0.64)
    fino = g.ruido(co, 90.0, 2.0)
    cav = g.rampa(ao, 0.5, 0.9, 1.0, 0.0)
    quina = g.vezes(borda, g.rampa(ao, 0.7, 0.92))
    mp = g.no('ShaderNodeMapping')
    g.liga(mp.inputs['Vector'], co)
    mp.inputs['Rotation'].default_value = (0.4, 0.9, 0.3)
    mp.inputs['Scale'].default_value = (70.0, 5.0, 5.0)
    risco = g.rampa(g.ruido(mp.outputs[0], 1.0, 2.0), 0.6, 0.68)
    v = g.soma(g.lin(mancha, -0.32, 1.0), g.lin(cav, -0.42, 0.0))
    v = g.soma(v, g.lin(quina, 0.22, 0.0))
    v = g.soma(v, g.lin(fino, 0.06, -0.03))
    tom = g.vec('SCALE', cor, escala=v)
    rug = g.soma(g.lin(mancha, 0.26, 0.36), g.lin(cav, 0.3, 0.0))
    rug = g.soma(rug, g.lin(quina, -0.17, 0.0))
    rug = g.soma(rug, g.lin(risco, 0.1, 0.0))
    met = 1.0
    if patina is not None:
        # Azinhavre: nasce nas cavidades e nas manchas e deixa de ser metal.
        p = g.rampa(g.soma(g.vezes(cav, 0.9), g.vezes(g.vezes(mancha, g.ruido(co, 5.0, 3.0)), 0.9)), 0.3, 0.75)
        tom = g.mist(p, tom, g.vec('SCALE', patina, escala=g.lin(fino, 0.3, 0.85)))
        rug = g.soma(rug, g.lin(p, 0.3, 0.0))
        met = g.lin(p, -0.85, 1.0)
    rug = g.rampa(rug, 0.16, 0.95, 0.16, 0.95, suave=False)
    alt = g.soma(g.lin(g.voronoi(co, martelo, 'SMOOTH_F1', suave=0.8), 0.6, 0.0), g.lin(risco, -0.25, 0.0))
    alt = g.soma(alt, g.lin(fino, 0.08, 0.0))
    return g.fecha(tom, rug, met, alt, relevo, 0.006)


def material_quinas(raio=0.02):
    """Material temporário: emite 1 onde a superfície dobra (quinas e cantos), 0 nas faces lisas."""
    g = Grafo('MAT_Tmp_Quinas')
    bv = g.no('ShaderNodeBevel', samples=8)
    bv.inputs['Radius'].default_value = raio
    d = g.vec('DOT_PRODUCT', bv.outputs[0], g.no('ShaderNodeNewGeometry').outputs['Normal'])
    m = g.rampa(g.f('SUBTRACT', 1.0, d), 0.008, 0.11)
    e = g.no('ShaderNodeEmission')
    e.name = 'x_emite_metal'
    g.liga(e.inputs[0], m)
    s = g.no('ShaderNodeOutputMaterial')
    s.name = 'x_saida'
    g.nt.links.new(e.outputs[0], s.inputs[0])
    return g.mat


def brilho(nome, cor=(0.25, 0.85, 0.95), forca=1.0):
    g = Grafo(nome)
    p = g.no('ShaderNodeBsdfPrincipled')
    p.inputs['Base Color'].default_value = (0.02, 0.02, 0.02, 1.0)
    p.inputs['Roughness'].default_value = 0.4
    p.inputs['Emission Color'].default_value = (*cor, 1.0)
    p.inputs['Emission Strength'].default_value = forca
    s = g.no('ShaderNodeOutputMaterial')
    g.nt.links.new(p.outputs[0], s.inputs[0])
    g.mat.diffuse_color = (*cor, 1.0)
    return g.mat


# ---------------------------------------------------------------- bake


def imagem(nome, lado, dados=False, fundo=(0.5, 0.5, 0.5, 1.0)):
    img = bpy.data.images.get(nome)
    if img is not None and (img.size[0] != lado or img.size[1] != lado):
        bpy.data.images.remove(img)
        img = None
    if img is None:
        img = bpy.data.images.new(nome, lado, lado, alpha=False, float_buffer=False)
    img.colorspace_settings.name = 'Non-Color' if dados else 'sRGB'
    px = np.empty((lado * lado, 4), np.float32)
    px[:] = fundo
    img.pixels.foreach_set(px.ravel())
    return img


def le(img):
    a = np.empty(img.size[0] * img.size[1] * 4, np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(img.size[1], img.size[0], 4)


def grava(img, a):
    img.pixels.foreach_set(np.ascontiguousarray(a, np.float32).ravel())
    img.update()


def _alvo(mat, img):
    nt = mat.node_tree
    n = nt.nodes.get('x_alvo') or nt.nodes.new('ShaderNodeTexImage')
    n.name = 'x_alvo'
    n.image = img
    for o in nt.nodes:
        o.select = False
    n.select = True
    nt.nodes.active = n


def junta(objs, nome):
    """Cópia única de vários objetos (mesmos UVs e normais), para assar tudo num atlas de uma vez."""
    vl = bpy.context.view_layer
    velho = bpy.data.objects.get(nome)
    if velho is not None:
        bpy.data.objects.remove(velho, do_unlink=True)
    copias = []
    for o in objs:
        c = o.copy()
        c.data = o.data.copy()
        bpy.context.scene.collection.objects.link(c)
        copias.append(c)
    for o in vl.objects:
        o.select_set(False)
    for c in copias:
        c.select_set(True)
    vl.objects.active = copias[0]
    if len(copias) > 1:
        bpy.ops.object.join()
    j = vl.objects.active
    j.name = nome
    return j


def assa(obj, img, tipo, amostras=1, margem=8, emite=None):
    """Assa um passe do objeto na imagem. `emite` ('cor' ou 'metal') liga essa emissão no lugar do Principled."""
    cena = bpy.context.scene
    vl = bpy.context.view_layer
    for m in obj.data.materials:
        _alvo(m, img)
        nt = m.node_tree
        saida, p = nt.nodes.get('x_saida'), nt.nodes.get('x_principled')
        e = nt.nodes.get('x_emite_' + emite) if emite else None
        if saida and (e or p):
            nt.links.new((e or p).outputs[0], saida.inputs[0])
    for o in vl.objects:
        o.select_set(False)
    obj.select_set(True)
    vl.objects.active = obj
    motor, amostras0 = cena.render.engine, None
    t0 = time.time()
    try:
        cena.render.engine = 'CYCLES'
        amostras0 = cena.cycles.samples
        cena.cycles.samples = amostras
        bpy.ops.object.bake(type=tipo, margin=margem, use_clear=False, use_selected_to_active=False, target='IMAGE_TEXTURES')
    finally:
        if amostras0 is not None:
            cena.cycles.samples = amostras0
        cena.render.engine = motor
        for m in obj.data.materials:
            nt = m.node_tree
            saida, p = nt.nodes.get('x_saida'), nt.nodes.get('x_principled')
            if saida and p:
                nt.links.new(p.outputs[0], saida.inputs[0])
    return round(time.time() - t0, 1)


def metade(a):
    """Reduz a imagem pela metade (média 2x2)."""
    h, w = a.shape[0] // 2, a.shape[1] // 2
    return a[:h * 2, :w * 2].reshape(h, 2, w, 2, -1).mean(axis=(1, 3))


def mapas_da_malha(obj, prefixo, lado=2048, amostras_ao=64, amostras_quina=24, distancia_ao=0.6, raio_quina=0.02, ocultar=()):
    """Oclusão e máscara de quinas do objeto (usa um material temporário em todos os encaixes).

    `ocultar`: objetos que ocupam o mesmo lugar da cópia de bake (os originais) e que fariam sombra nela.
    """
    cena = bpy.context.scene
    visiveis = [(o, o.hide_render) for o in ocultar]
    ao = imagem(prefixo + '_AO', lado, True, (1, 1, 1, 1))
    qn = imagem(prefixo + '_Quinas', lado, True, (0, 0, 0, 1))
    tmp = material_quinas(raio_quina)
    mats = list(obj.data.materials)
    for i in range(len(mats)):
        obj.data.materials[i] = tmp
    mundo = cena.world
    dist0 = mundo.light_settings.distance if mundo else None
    try:
        for o in ocultar:
            o.hide_render = True
        if mundo:
            mundo.light_settings.distance = distancia_ao
        t = [assa(obj, ao, 'AO', amostras_ao), assa(obj, qn, 'EMIT', amostras_quina, emite='metal')]
    finally:
        if mundo:
            mundo.light_settings.distance = dist0
        for i, m in enumerate(mats):
            obj.data.materials[i] = m
        for o, v in visiveis:
            o.hide_render = v
    return ao, qn, t


def texturas(obj, prefixo, lado=2048, lado_orm=1024, lado_n=2048, pasta=None):
    """Assa cor, rugosidade, metal e normal dos materiais atuais do objeto e monta a ORM."""
    ao = bpy.data.images[prefixo + '_AO']
    bc = imagem('T_' + prefixo + '_BC', lado, False, (0.5, 0.5, 0.5, 1))
    nm = imagem('T_' + prefixo + '_N', lado_n, True, (0.5, 0.5, 1.0, 1))
    rg = imagem(prefixo + '_Rug', lado_orm, True, (0.6, 0.6, 0.6, 1))
    mt = imagem(prefixo + '_Metal', lado_orm, True, (0, 0, 0, 1))
    orm = imagem('T_' + prefixo + '_ORM', lado_orm, True, (1, 0.6, 0, 1))
    t = [assa(obj, bc, 'EMIT', 1, 8, emite='cor'), assa(obj, nm, 'NORMAL', 1, 8 * lado_n // lado),
         assa(obj, rg, 'ROUGHNESS', 1, 8 * lado_orm // lado), assa(obj, mt, 'EMIT', 1, 8 * lado_orm // lado, emite='metal')]
    a = le(ao)
    while a.shape[0] > lado_orm:
        a = metade(a)
    o = np.ones((lado_orm, lado_orm, 4), np.float32)
    o[..., 0] = a[..., 0]
    o[..., 1] = le(rg)[..., 0]
    o[..., 2] = le(mt)[..., 0]
    grava(orm, o)
    if pasta:
        os.makedirs(pasta, exist_ok=True)
        for img in (bc, nm, orm):
            img.filepath_raw = os.path.join(pasta, img.name + '.png')
            img.file_format = 'PNG'
            img.save()
    return bc, orm, nm, t


# ---------------------------------------------------------------- materiais de exportação


def _grupo_gltf():
    """Grupo que o exportador glTF reconhece para ler a oclusão."""
    nome = 'glTF Material Output'
    ng = bpy.data.node_groups.get(nome)
    if ng is None:
        ng = bpy.data.node_groups.new(nome, 'ShaderNodeTree')
        ng.interface.new_socket(name='Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
        ng.nodes.new('NodeGroupInput')
    return ng


def exportavel(nome, bc, orm, nm, tinta=None):
    """Material final: cor, ORM (oclusão, rugosidade, metal) e normal vindos das texturas."""
    g = Grafo(nome)
    cor = g.imagem(bc)
    if tinta is not None:
        cor = g.mist(1.0, cor, tinta, 'MULTIPLY')
    sep = g.no('ShaderNodeSeparateColor', mode='RGB')
    g.liga(sep.inputs[0], g.imagem(orm))
    nmap = g.no('ShaderNodeNormalMap')
    g.liga(nmap.inputs['Color'], g.imagem(nm))
    p = g.no('ShaderNodeBsdfPrincipled')
    g.liga(p.inputs['Base Color'], cor)
    g.liga(p.inputs['Roughness'], sep.outputs[1])
    g.liga(p.inputs['Metallic'], sep.outputs[2])
    g.liga(p.inputs['Normal'], nmap.outputs[0])
    oc = g.no('ShaderNodeGroup')
    oc.node_tree = _grupo_gltf()
    g.liga(oc.inputs[0], sep.outputs[0])
    s = g.no('ShaderNodeOutputMaterial')
    g.nt.links.new(p.outputs[0], s.inputs[0])
    return g.mat


# ---------------------------------------------------------------- ambiente


def ambiente(caminho, w=256, h=128):
    """Ambiente HDR pequeno (equirretangular): céu de noite, lua fria, contraluz e um braseiro baixo.

    O arquivo sai espelhado na horizontal, que é como o Babylon.js lê um panorama. No site, com
    rotationY = r, a luz de azimute `az` chega da direção de ângulo 90° + az + r no plano (x, z)
    do tabuleiro. No Blender, `mundo` desfaz o espelho.
    """
    v, u = np.mgrid[0:h, 0:w].astype(np.float32)
    lon = (u + 0.5) / w * math.tau - math.pi
    lat = (v + 0.5) / h * math.pi - math.pi / 2
    d = np.stack((np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)), -1)
    t = np.clip(d[..., 2] * 0.5 + 0.5, 0, 1)[..., None]
    ceu, horizonte, chao = np.array((0.10, 0.13, 0.20)), np.array((0.075, 0.07, 0.085)), np.array((0.022, 0.018, 0.018))
    img = np.where(t > 0.5, horizonte + (ceu - horizonte) * (t - 0.5) * 2, chao + (horizonte - chao) * t * 2)

    def luz(az, el, cor, forca, abertura):
        a, e = math.radians(az), math.radians(el)
        c = np.array((math.cos(e) * math.cos(a), math.cos(e) * math.sin(a), math.sin(e)))
        ang = np.arccos(np.clip(d @ c, -1, 1))
        return np.exp(-(ang / math.radians(abertura)) ** 2)[..., None] * np.array(cor) * forca

    img = img + luz(0, 52, (0.78, 0.88, 1.0), 16.0, 15)      # lua (luz principal)
    img = img + luz(165, 24, (0.55, 0.72, 1.0), 7.0, 11)     # contraluz
    img = img + luz(-95, 6, (1.0, 0.42, 0.16), 3.2, 20)      # braseiro
    img = img + luz(60, 80, (0.9, 0.92, 1.0), 1.6, 34)       # claridade de cima
    _grava_hdr(caminho, img[::-1, ::-1])
    nome = os.path.basename(caminho)
    velha = bpy.data.images.get(nome)
    if velha is not None:
        bpy.data.images.remove(velha)
    return bpy.data.images.load(caminho, check_existing=False)


def _grava_hdr(caminho, rgb):
    """Grava um Radiance .hdr (RGBE); rgb = float [altura, largura, 3], linha 0 no alto da imagem.

    Escrito à mão porque salvar a imagem pelo Blender recodifica os valores para o espaço de cor dela.
    """
    h, w, _ = rgb.shape
    m = rgb.max(axis=2)
    f, e = np.frexp(np.maximum(m, 1e-32))
    rgbe = np.zeros((h, w, 4), np.uint8)
    rgbe[..., :3] = np.clip(rgb * (256.0 / np.exp2(e))[..., None], 0, 255).astype(np.uint8)
    rgbe[..., 3] = np.where(m > 1e-32, e + 128, 0).astype(np.uint8)
    with open(caminho, 'wb') as arq:
        arq.write(b"#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y %d +X %d\n" % (h, w))
        for y in range(h):
            arq.write(bytes((2, 2, w >> 8, w & 255)))
            for c in range(4):
                linha = rgbe[y, :, c].tobytes()
                for i in range(0, w, 128):
                    arq.write(bytes((len(linha[i:i + 128]),)) + linha[i:i + 128])


def mundo(img, forca=1.0, giro=0.0, espelho=True):
    """Liga a imagem de ambiente ao mundo da cena (para as prévias no Blender).

    Sem `espelho`, a luz de azimute `az` de `ambiente` chega do ângulo az − giro no plano (X, Y)
    do Blender, no mesmo sentido em que o site a põe em volta do tabuleiro. Com `espelho` (o
    padrão, usado na prévia do dark fantasy) os azimutes correm ao contrário: 180° + giro − az.
    """
    cena = bpy.context.scene
    w = cena.world or bpy.data.worlds.new('World')
    cena.world = w
    if not w.node_tree:
        w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    co = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Rotation'].default_value = (0.0, 0.0, giro)
    mp.inputs['Scale'].default_value = (-1.0 if espelho else 1.0, 1.0, 1.0)
    env = nt.nodes.new('ShaderNodeTexEnvironment')
    env.image = img
    bg = nt.nodes.new('ShaderNodeBackground')
    bg.inputs[1].default_value = forca
    # A câmera vê um fundo escuro liso; a luz e os reflexos continuam vindo da imagem.
    fundo = nt.nodes.new('ShaderNodeBackground')
    fundo.inputs[0].default_value = (0.012, 0.012, 0.016, 1.0)
    caminho = nt.nodes.new('ShaderNodeLightPath')
    mix = nt.nodes.new('ShaderNodeMixShader')
    out = nt.nodes.new('ShaderNodeOutputWorld')
    nt.links.new(co.outputs['Generated'], mp.inputs['Vector'])
    nt.links.new(mp.outputs[0], env.inputs[0])
    nt.links.new(env.outputs[0], bg.inputs[0])
    nt.links.new(caminho.outputs[0], mix.inputs[0])
    nt.links.new(bg.outputs[0], mix.inputs[1])
    nt.links.new(fundo.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs[0])
    return w
