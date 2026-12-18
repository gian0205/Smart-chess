# -*- coding: utf-8 -*-
"""Materiais do xadrez de vidro, textura de espessura e ambiente de estúdio.

O vidro sai no glTF com as extensões padrão (transmissão e volume). A espessura de cada ponto
da peça é assada numa textura: com ela o vidro fumê escurece onde a peça é mais grossa e a
refração desvia mais a imagem do fundo.
"""
import math
import os
import time

import bpy
import numpy as np

import xadrez_materiais as M

# A textura de espessura vai de 0 a 1; 1 vale esta distância, em unidades da cena (1 = uma casa).
ESPESSURA_MAX = 0.6


def _grupo_gltf():
    """Grupo que o exportador glTF reconhece para ler a oclusão e a espessura."""
    nome = 'glTF Material Output'
    ng = bpy.data.node_groups.get(nome)
    if ng is None:
        ng = bpy.data.node_groups.new(nome, 'ShaderNodeTree')
        ng.nodes.new('NodeGroupInput')
    tem = {i.name for i in ng.interface.items_tree if getattr(i, 'in_out', None) == 'INPUT'}
    for s in ('Occlusion', 'Thickness'):
        if s not in tem:
            ng.interface.new_socket(name=s, in_out='INPUT', socket_type='NodeSocketFloat')
    return ng


def vidro(nome, cor=(1.0, 1.0, 1.0), rug=0.03, transmissao=1.0, ior=1.5, tinta=None, alcance=1.0, espessura=None):
    """Vidro para a prévia no Blender e para o glTF.

    `tinta` e `alcance`: a cor que a luz ganha depois de atravessar `alcance` unidades de vidro.
    `espessura`: a imagem de espessura (0..1 de ESPESSURA_MAX) ou um número, em unidades da cena.
    """
    g = M.Grafo(nome)
    p = g.no('ShaderNodeBsdfPrincipled')
    p.inputs['Base Color'].default_value = (*cor, 1.0)
    p.inputs['Roughness'].default_value = rug
    p.inputs['Metallic'].default_value = 0.0
    p.inputs['IOR'].default_value = ior
    p.inputs['Transmission Weight'].default_value = transmissao
    s = g.no('ShaderNodeOutputMaterial')
    g.nt.links.new(p.outputs[0], s.inputs['Surface'])
    if tinta is not None:
        v = g.no('ShaderNodeVolumeAbsorption')
        v.inputs['Color'].default_value = (*tinta, 1.0)
        v.inputs['Density'].default_value = 1.0 / alcance
        g.nt.links.new(v.outputs[0], s.inputs['Volume'])
    if espessura is not None:
        saida = g.no('ShaderNodeGroup')
        saida.node_tree = _grupo_gltf()
        if isinstance(espessura, (int, float)):
            saida.inputs['Thickness'].default_value = espessura
        else:
            g.liga(saida.inputs['Thickness'], g.f('MULTIPLY', g.imagem(espessura), ESPESSURA_MAX))
    # Prévia no EEVEE: refração de verdade, quando a versão do Blender tem a opção.
    for attr in ('use_raytrace_refraction', 'use_screen_refraction'):
        if hasattr(g.mat, attr):
            setattr(g.mat, attr, True)
    g.mat.diffuse_color = (*cor, 0.5)
    return g.mat


def opaco(nome, cor, rug=0.5, metal=0.0):
    """Material liso sem textura (base escura, aço)."""
    g = M.Grafo(nome)
    p = g.no('ShaderNodeBsdfPrincipled')
    p.inputs['Base Color'].default_value = (*cor, 1.0)
    p.inputs['Roughness'].default_value = rug
    p.inputs['Metallic'].default_value = metal
    s = g.no('ShaderNodeOutputMaterial')
    g.nt.links.new(p.outputs[0], s.inputs['Surface'])
    g.mat.diffuse_color = (*cor, 1.0)
    return g.mat


# ---------------------------------------------------------------- espessura


def material_espessura(passos=6, amostras=16):
    """Material temporário: emite a distância média que um raio percorre por dentro do vidro.

    Cada nó de oclusão "por dentro" dá a fração dos raios que andam mais que a distância dele;
    somar as frações de várias distâncias é integrar a distância média (limitada a ESPESSURA_MAX).
    """
    g = M.Grafo('MAT_Tmp_Espessura')
    soma = None
    for i in range(passos):
        ao = g.no('ShaderNodeAmbientOcclusion', inside=True, only_local=True, samples=amostras)
        ao.inputs['Distance'].default_value = ESPESSURA_MAX * (i + 0.5) / passos
        soma = ao.outputs['AO'] if soma is None else g.soma(soma, ao.outputs['AO'])
    e = g.no('ShaderNodeEmission')
    e.name = 'x_emite_metal'
    g.liga(e.inputs[0], g.vezes(soma, 1.0 / passos))
    s = g.no('ShaderNodeOutputMaterial')
    s.name = 'x_saida'
    g.nt.links.new(e.outputs[0], s.inputs[0])
    return g.mat


def _borra(a, vezes=2):
    """Média 3x3 repetida: tira o grão do bake sem mexer na forma."""
    for _ in range(vezes):
        b = np.pad(a, ((1, 1), (1, 1), (0, 0)), mode='edge')
        a = sum(b[1 + dy:b.shape[0] - 1 + dy, 1 + dx:b.shape[1] - 1 + dx] for dy in (-1, 0, 1) for dx in (-1, 0, 1)) / 9.0
    return a


def _macico(objs, nome, voxel):
    """Cópia dos objetos fundida num volume só (remalha por voxels): some o que fica por dentro.

    As peças são feitas de cascas fechadas que se atravessam (sapata, corpo, remates). Medida nelas,
    a espessura pararia na primeira casca de dentro; medida no volume fundido, vai até o outro lado.
    """
    vl = bpy.context.view_layer
    o = M.junta(objs, nome)
    for m in list(o.modifiers):
        o.modifiers.remove(m)
    mod = o.modifiers.new('x_voxel', 'REMESH')
    mod.mode = 'VOXEL'
    mod.voxel_size = voxel
    mod.adaptivity = 0.0
    mod.use_smooth_shade = True
    for outro in vl.objects:
        outro.select_set(False)
    o.select_set(True)
    vl.objects.active = o
    bpy.ops.object.modifier_apply(modifier=mod.name)
    return o


def _some(obj):
    dados = obj.data
    bpy.data.objects.remove(obj, do_unlink=True)
    if dados.users == 0:
        bpy.data.meshes.remove(dados)


def espessura(objs, nome='T_Vidro_Pecas_Esp', lado=1024, amostras=48, pasta=None, voxel=0.007):
    """Assa a espessura do vidro dos objetos (que dividem um atlas de UV) numa imagem em tons de cinza.

    A medida é tirada do volume fundido das peças e transferida para o atlas delas (bake de um
    objeto para o outro). As faces que ficam por dentro do vidro não aparecem e saem pretas.
    """
    cena, vl = bpy.context.scene, bpy.context.view_layer
    alvo = M.junta(objs, 'TMP_Bake_Vidro')
    fonte = _macico(objs, 'TMP_Bake_Vidro_Macico', voxel)
    escondidos = [(o, o.hide_render) for o in objs]
    motor, amostras0 = cena.render.engine, None
    t0 = time.time()
    try:
        img = M.imagem(nome, lado, True, (0.0, 0.0, 0.0, 1.0))
        fonte.data.materials.clear()
        fonte.data.materials.append(material_espessura())
        g = M.Grafo('MAT_Tmp_Alvo')
        for i in range(len(alvo.data.materials)):
            alvo.data.materials[i] = g.mat
        M._alvo(g.mat, img)
        for o in objs:
            o.hide_render = True
        for o in vl.objects:
            o.select_set(False)
        fonte.select_set(True)
        alvo.select_set(True)
        vl.objects.active = alvo
        cena.render.engine = 'CYCLES'
        amostras0 = cena.cycles.samples
        cena.cycles.samples = amostras
        bpy.ops.object.bake(type='EMIT', margin=8, use_clear=False, use_selected_to_active=True,
                            cage_extrusion=voxel * 2, max_ray_distance=voxel * 5, target='IMAGE_TEXTURES')
    finally:
        if amostras0 is not None:
            cena.cycles.samples = amostras0
        cena.render.engine = motor
        for o, v in escondidos:
            o.hide_render = v
        tris = len(fonte.data.polygons)
        _some(alvo)
        _some(fonte)
    tempo = dict(bake_s=round(time.time() - t0, 1), faces_do_volume=tris)
    a = _borra(M.le(img))
    a[..., 3] = 1.0
    M.grava(img, a)
    if pasta:
        os.makedirs(pasta, exist_ok=True)
        img.filepath_raw = os.path.join(pasta, img.name + '.png')
        img.file_format = 'PNG'
        img.save()
    return img, tempo


# ---------------------------------------------------------------- ambiente


def ambiente(caminho, w=256, h=128):
    """Ambiente HDR de estúdio (equirretangular): fundo cinza-escuro e caixas de luz.

    Vidro pede luzes grandes e de borda definida: são elas que aparecem refletidas nas peças.
    Os ângulos seguem a convenção de `xadrez_materiais.ambiente` (azimute 0 = a luz principal,
    do lado do sol da cena do site) e o arquivo também sai espelhado, como o Babylon.js lê.

    O tampo é um espelho deitado: na vista inicial do jogo ele reflete o céu que fica do outro
    lado do tabuleiro, entre os azimutes 109° e 180° e de 30° a 62° de altura. Nenhuma caixa de
    luz forte pode ficar ali, senão o reflexo dela cobre as casas. Por isso o enchimento vem do
    lado de quem joga e as tiras de recorte ficam baixas, atrás das peças.
    """
    v, u = np.mgrid[0:h, 0:w].astype(np.float32)
    lon = (u + 0.5) / w * math.tau - math.pi
    lat = (v + 0.5) / h * math.pi - math.pi / 2
    d = np.stack((np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)), -1)
    t = np.clip(d[..., 2] * 0.5 + 0.5, 0, 1)[..., None]
    teto, horizonte, chao = np.array((0.16, 0.17, 0.19)), np.array((0.075, 0.08, 0.09)), np.array((0.02, 0.02, 0.022))
    img = np.where(t > 0.5, horizonte + (teto - horizonte) * (t - 0.5) * 2, chao + (horizonte - chao) * t * 2)

    def degrau(x, a, b):
        k = np.clip((x - a) / (b - a), 0, 1)
        return k * k * (3 - 2 * k)

    def caixa(az, el, largura, altura, cor, forca, borda=0.18):
        """Caixa de luz retangular (graus) centrada na direção (az, el), com a borda suavizada."""
        a, e = math.radians(az), math.radians(el)
        c = np.array((math.cos(e) * math.cos(a), math.cos(e) * math.sin(a), math.sin(e)))
        lado = np.array((-math.sin(a), math.cos(a), 0.0))
        cima = np.cross(c, lado)
        frente = d @ c
        x = np.degrees(np.arctan2(d @ lado, np.maximum(frente, 1e-6)))
        y = np.degrees(np.arctan2(d @ cima, np.maximum(frente, 1e-6)))
        mx = 1 - degrau(np.abs(x), largura / 2 * (1 - borda), largura / 2 * (1 + borda))
        my = 1 - degrau(np.abs(y), altura / 2 * (1 - borda), altura / 2 * (1 + borda))
        return ((frente > 0) * mx * my)[..., None] * np.array(cor) * forca

    img = img + caixa(0, 50, 46, 30, (1.0, 0.98, 0.95), 15.0)        # principal: à direita, por trás de quem joga
    img = img + caixa(-106, 30, 62, 34, (0.80, 0.90, 1.0), 2.6)      # enchimento: à esquerda de quem joga
    img = img + caixa(-176, 14, 10, 30, (0.88, 0.95, 1.0), 11.0)     # tira de recorte, atrás à esquerda
    img = img + caixa(104, 14, 8, 30, (1.0, 0.96, 0.9), 7.0)         # tira de recorte, atrás à direita
    img = img + caixa(0, 88, 60, 60, (0.92, 0.96, 1.0), 1.5)         # teto
    # Parede do fundo, clareada de leve: é o que o tampo espelha na vista inicial. Fraca e sem
    # borda definida, dá ao vidro um véu de reflexo no lado de lá sem esconder as casas.
    img = img + caixa(145, 36, 80, 30, (0.85, 0.92, 1.0), 0.9, borda=0.7)
    M._grava_hdr(caminho, img[::-1, ::-1])
    nome = os.path.basename(caminho)
    velha = bpy.data.images.get(nome)
    if velha is not None:
        bpy.data.images.remove(velha)
    return bpy.data.images.load(caminho, check_existing=False)
