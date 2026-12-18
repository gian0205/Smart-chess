# -*- coding: utf-8 -*-
"""Organização da cena: coleções, materiais de trabalho, montagem, revisão e exportação."""
import json
import math
import os
import struct

import bmesh
import bpy

import xadrez_kit as K
import xadrez_moldura as F
import xadrez_pecas as P

FILEIRA_Y = -7.0
PASSO_X = 1.5


def principled(mat):
    """Nó Principled do material (cria o par Principled + saída se o material estiver vazio)."""
    if not mat.node_tree:
        mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if bsdf is None:
        bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
        out = next((n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'), None) or nt.nodes.new('ShaderNodeOutputMaterial')
        nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    return bsdf


def material(nome, cor, metal=0.0, rug=0.5, emissao=None, forca=0.0):
    mat = bpy.data.materials.get(nome) or bpy.data.materials.new(nome)
    b = principled(mat)
    b.inputs['Base Color'].default_value = (*cor, 1.0)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rug
    if emissao is not None:
        b.inputs['Emission Color'].default_value = (*emissao, 1.0)
        b.inputs['Emission Strength'].default_value = forca
    mat.diffuse_color = (*(emissao or cor), 1.0)
    return mat


def materiais_pecas():
    return [
        bpy.data.materials.get('MAT_Peca_Corpo') or material('MAT_Peca_Corpo', (0.72, 0.68, 0.58), 0.0, 0.55),
        bpy.data.materials.get('MAT_Peca_Adorno') or material('MAT_Peca_Adorno', (0.20, 0.18, 0.17), 1.0, 0.38),
        bpy.data.materials.get('MAT_Peca_Brilho') or material('MAT_Peca_Brilho', (0.02, 0.05, 0.06), 0.0, 0.4, (0.25, 0.85, 0.95), 5.0),
    ]


def colecoes():
    raiz = K.colecao('COL_Xadrez')
    return {n: K.colecao(n, raiz) for n in ('COL_Pecas', 'COL_Moldura', 'COL_Lookdev', 'COL_Backup_v1')}


def guarda_v1():
    """Leva os modelos antigos para COL_Backup_v1 (escondida) e as luzes e a câmera para COL_Lookdev."""
    cols = colecoes()
    for nome in ('Peao', 'Torre', 'Cavalo', 'Bispo', 'Dama', 'Rei', 'Tabuleiro'):
        o = bpy.data.objects.get(nome)
        if o is None:
            continue
        for c in list(o.users_collection):
            c.objects.unlink(o)
        cols['COL_Backup_v1'].objects.link(o)
        o.name = nome + '_v1'
    novos = {'Previa_Luz1': 'LGT_Key_Principal', 'Previa_Luz2': 'LGT_Fill_Lateral', 'Previa_Camera': 'CAM_Lookdev_Tabuleiro',
             'Previa_Chao': 'SM_Lookdev_Chao', 'Previa_Tampo': 'SM_Lookdev_Tampo', 'Previa_Borda': 'SM_Lookdev_Borda'}
    for velho, novo in novos.items():
        o = bpy.data.objects.get(velho)
        if o is None:
            continue
        for c in list(o.users_collection):
            c.objects.unlink(o)
        cols['COL_Lookdev'].objects.link(o)
        o.name = novo
    cols['COL_Backup_v1'].hide_viewport = True
    cols['COL_Backup_v1'].hide_render = True
    velha = bpy.data.collections.get('Collection')
    if velha and not velha.objects and not velha.children:
        bpy.data.collections.remove(velha)
    return cols


def monta(nomes=None):
    """(Re)constrói as peças pedidas e as põe em fila na frente do tabuleiro."""
    cols = colecoes()
    mats = materiais_pecas()
    out = []
    for nome in nomes or P.ORDEM:
        bm = K.novo()
        P.DESENHOS[nome](bm)
        obj = K.fecha(bm, P.NOMES[nome], cols['COL_Pecas'], mats)
        i = P.ORDEM.index(nome)
        obj.location = ((i - (len(P.ORDEM) - 1) / 2) * PASSO_X, FILEIRA_Y, 0.0)
        out.append(K.confere(obj))
    return out


def materiais_moldura():
    return [
        bpy.data.materials.get('MAT_Moldura_Pedra') or material('MAT_Moldura_Pedra', (0.12, 0.11, 0.13), 0.0, 0.7),
        bpy.data.materials.get('MAT_Moldura_Bronze') or material('MAT_Moldura_Bronze', (0.55, 0.36, 0.17), 1.0, 0.45),
        bpy.data.materials.get('MAT_Moldura_Runa') or material('MAT_Moldura_Runa', (0.03, 0.02, 0.06), 0.0, 0.4, (0.62, 0.3, 1.0), 4.0),
    ]


def monta_moldura():
    """(Re)constrói a unidade da moldura: um lado mais um bloco de canto."""
    cols = colecoes()
    bm = K.novo()
    F.unidade(bm)
    obj = K.fecha(bm, 'SM_Xadrez_Moldura_Lado', cols['COL_Moldura'], materiais_moldura())
    return obj, K.confere(obj)


def copias_giradas(obj, prefixo='TMP_Moldura_Giro'):
    """As outras três cópias (dados ligados) da unidade, giradas de 90 em 90 graus."""
    out = []
    for k in (1, 2, 3):
        nome = '%s_%d' % (prefixo, k)
        c = bpy.data.objects.get(nome) or bpy.data.objects.new(nome, obj.data)
        c.data = obj.data
        c.rotation_euler = (0.0, 0.0, math.pi / 2 * k)
        if c.name not in obj.users_collection[0].objects:
            obj.users_collection[0].objects.link(c)
        out.append(c)
    return out


def moldura_inteira(unidade, giros, nome='SM_Xadrez_Moldura'):
    """Junta o lado e as três cópias giradas no objeto final da moldura."""
    import xadrez_materiais as M
    obj = M.junta([unidade] + list(giros), nome)
    col = colecoes()['COL_Moldura']
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)
    obj.data.name = nome
    for o in [unidade] + list(giros):
        o.hide_viewport = True
        o.hide_render = True
    return obj


def revisa(obj, tris_max):
    """Auditoria de um objeto antes de exportar: orçamento, malha, UV, transformações e materiais."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    uv = bm.loops.layers.uv.active
    tris = sum(len(f.verts) - 2 for f in bm.faces)
    fora = degeneradas = 0
    for f in bm.faces:
        if f.calc_area() < 1e-10:
            degeneradas += 1
        if any(not (-1e-4 <= c <= 1.0001) for loop in f.loops for c in loop[uv].uv):
            fora += 1
    r = dict(
        nome=obj.name, tris=tris, orcamento=tris_max, dentro_do_orcamento=tris <= tris_max,
        vertices=len(bm.verts), soltos=sum(1 for v in bm.verts if not v.link_faces),
        arestas_multiplas=sum(1 for e in bm.edges if len(e.link_faces) > 2), faces_degeneradas=degeneradas,
        uv_fora=fora, camadas_uv=len(obj.data.uv_layers), materiais=[m.name for m in obj.data.materials],
        escala=tuple(round(v, 4) for v in obj.scale), rotacao=tuple(round(v, 4) for v in obj.rotation_euler),
        base_z=round(min(v.co.z for v in bm.verts), 4), modificadores=len(obj.modifiers),
    )
    bm.free()
    return r


def exporta(objs, caminho, no_centro=True, formato='WEBP', qualidade=85):
    """Exporta os objetos num .glb (Y para cima, sem câmera, luz ou animação). Peças saem com a base na origem."""
    vl = bpy.context.view_layer
    guardado = [(o, o.location.copy()) for o in objs]
    try:
        for o in vl.objects:
            o.select_set(False)
        for o in objs:
            if no_centro:
                o.location = (0.0, 0.0, 0.0)
            o.select_set(True)
        vl.objects.active = objs[0]
        vl.update()
        bpy.ops.export_scene.gltf(
            filepath=caminho, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
            export_cameras=False, export_lights=False, export_animations=False, export_extras=False,
            export_image_format=formato, export_image_quality=qualidade,
        )
    finally:
        for o, loc in guardado:
            o.location = loc
        vl.update()
    return le_glb(caminho)


def le_glb(caminho):
    """Resumo do .glb gravado: tamanho, malhas, materiais, texturas e extensões."""
    with open(caminho, 'rb') as f:
        dados = f.read()
    _, _, total = struct.unpack('<4sII', dados[:12])
    tam, _ = struct.unpack('<I4s', dados[12:20])
    j = json.loads(dados[20:20 + tam].decode('utf-8'))
    acc = j.get('accessors', [])
    malhas = []
    for m in j.get('meshes', []):
        prims = []
        for pr in m['primitives']:
            mat = j['materials'][pr['material']]['name'] if 'material' in pr else None
            prims.append((mat, acc[pr['indices']]['count'] // 3, sorted(pr['attributes'])))
        malhas.append((m['name'], prims))
    imagens = []
    for im in j.get('images', []):
        bv = j['bufferViews'][im['bufferView']] if 'bufferView' in im else None
        imagens.append((im.get('name'), im.get('mimeType'), (bv['byteLength'] // 1024) if bv else None))
    return dict(
        kb=os.path.getsize(caminho) // 1024, total=total, nos=[n['name'] for n in j.get('nodes', [])], malhas=malhas,
        materiais=[(m['name'], sorted(k for k in m if k != 'name')) for m in j.get('materials', [])],
        imagens=imagens, usadas=j.get('extensionsUsed'), exigidas=j.get('extensionsRequired'),
        geometria_kb=sum(b['byteLength'] for b in j.get('buffers', [])) // 1024 - sum(i[2] or 0 for i in imagens),
    )
