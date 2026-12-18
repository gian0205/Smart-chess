"""Roteiro de produção: das malhas até os arquivos que o site carrega.

No console de Python do Blender, com blender/xadrez-dark-fantasy.blend aberto:

    import sys
    sys.path.insert(0, r"C:\\smartchess\\blender\\scripts")
    import xadrez_producao as X
    X.tudo()

`tudo` refaz as peças e a moldura (malha, UV, texturas), revisa e exporta. Também dá para
rodar por partes: X.pecas(), X.moldura(), X.ambiente(), X.exporta(), X.limpa().
Os modelos (.glb) e o céu (.hdr) ficam em public/models. As texturas mestras (PNG) ficam em
blender/texturas, fora do Git porque pesam e este roteiro as refaz: num clone novo o .blend abre
sem elas até `tudo` rodar uma vez (uns dois minutos).
"""
import math
import os

import bpy

import xadrez_cena as C
import xadrez_kit as K
import xadrez_materiais as M
import xadrez_pecas as P

RAIZ = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
TEXTURAS = os.path.join(RAIZ, 'blender', 'texturas')
MODELOS = os.path.join(RAIZ, 'public', 'models')

# Orçamento de triângulos (jogo para a web: 32 peças e a moldura na tela ao mesmo tempo).
ORCAMENTO = {'Peao': 2000, 'Torre': 4000, 'Cavalo': 5000, 'Bispo': 4000, 'Dama': 4000, 'Rei': 4000}
ORCAMENTO_MOLDURA = 16000
MOLDURA = 'SM_Xadrez_Moldura'


def _pecas():
    return [bpy.data.objects[P.NOMES[n]] for n in P.ORDEM]


def _apaga(obj):
    dados = obj.data
    bpy.data.objects.remove(obj, do_unlink=True)
    if dados is not None and dados.users == 0:
        bpy.data.meshes.remove(dados)


def pecas():
    """As seis peças: malha, UV num atlas só e texturas (osso rachado, metal batido, brilho)."""
    C.monta()
    objs = _pecas()
    K.abre_uv(objs)
    # Uma cópia única de todas, para as margens do bake de uma peça não passarem por cima de outra.
    copia = M.junta(objs, 'TMP_Bake_Pecas')
    try:
        ao, quinas, _ = M.mapas_da_malha(copia, 'Xadrez_Pecas', lado=2048, amostras_ao=96, amostras_quina=24, ocultar=objs)
        copia.data.materials[0] = M.pedra('MAT_Proc_Peca_Pedra', ao, quinas)
        copia.data.materials[1] = M.metal('MAT_Proc_Peca_Ferro', ao, quinas)
        bc, orm, nm, _ = M.texturas(copia, 'Xadrez_Pecas', 2048, 1024, 2048, pasta=TEXTURAS)
    finally:
        _apaga(copia)
    # As tintas são as das brancas; o site troca a tinta para fazer as pretas.
    M.exportavel('MAT_Peca_Corpo', bc, orm, nm, tinta=(0.87, 0.82, 0.71))
    M.exportavel('MAT_Peca_Adorno', bc, orm, nm, tinta=(0.83, 0.62, 0.32))
    M.brilho('MAT_Peca_Brilho', (0.25, 0.85, 0.95), 3.0)
    return objs


def moldura():
    """A moldura: um lado com o canto, texturizado (basalto, bronze, runas) e repetido nos quatro lados."""
    velha = bpy.data.objects.get(MOLDURA)
    if velha is not None:
        _apaga(velha)
    lado, _ = C.monta_moldura()
    giros = C.copias_giradas(lado)
    for o in [lado] + giros:
        o.hide_viewport = False
        o.hide_render = False
    K.abre_uv([lado], margem=0.004)
    # Tampo provisório, do tamanho do tampo do site: faz a sombra de contato na borda de dentro.
    meio = 1024 / 118 / 2
    malha = bpy.data.meshes.new('TMP_Tampo')
    malha.from_pydata([(-meio, -meio, 0), (meio, -meio, 0), (meio, meio, 0), (-meio, meio, 0)], [], [(0, 1, 2, 3)])
    tampo = bpy.data.objects.new('TMP_Tampo', malha)
    bpy.context.scene.collection.objects.link(tampo)
    bancada = bpy.data.objects.get('SM_Lookdev_Bancada')
    try:
        ao, quinas, _ = M.mapas_da_malha(lado, 'Xadrez_Moldura', lado=2048, amostras_ao=96, amostras_quina=24,
                                         ocultar=[bancada] if bancada else [])
        lado.data.materials[0] = M.pedra('MAT_Proc_Moldura_Pedra', ao, quinas, cor=(0.085, 0.08, 0.098), sujeira=(0.6, 0.55, 0.5),
                                         desgaste=0.6, cinza=(0.19, 0.185, 0.19), rach=3.4, grao=40.0, relevo=0.45)
        lado.data.materials[1] = M.metal('MAT_Proc_Moldura_Bronze', ao, quinas, cor=(0.60, 0.38, 0.17), patina=(0.14, 0.33, 0.27),
                                         martelo=30.0, relevo=0.3)
        bc, orm, nm, _ = M.texturas(lado, 'Xadrez_Moldura', 2048, 1024, 1024, pasta=TEXTURAS)
    finally:
        _apaga(tampo)
    lado.data.materials[0] = M.exportavel('MAT_Moldura_Pedra', bc, orm, nm)
    lado.data.materials[1] = M.exportavel('MAT_Moldura_Bronze', bc, orm, nm)
    lado.data.materials[2] = M.brilho('MAT_Moldura_Runa', (0.62, 0.3, 1.0), 3.0)
    return C.moldura_inteira(lado, giros)


def ambiente():
    """O céu noturno em HDR que ilumina a cena no site, e a prévia dele no Blender."""
    img = M.ambiente(os.path.join(MODELOS, 'ambiente-dark-fantasy.hdr'))
    M.mundo(img, 1.0, math.radians(-60))
    return img


def revisa():
    """Auditoria antes de exportar: devolve (relatório, problemas)."""
    relatorio = [C.revisa(bpy.data.objects[P.NOMES[n]], ORCAMENTO[n]) for n in P.ORDEM]
    relatorio.append(C.revisa(bpy.data.objects[MOLDURA], ORCAMENTO_MOLDURA))
    problemas = []
    for r in relatorio:
        if not r['dentro_do_orcamento']:
            problemas.append('%s: %d triângulos (limite %d)' % (r['nome'], r['tris'], r['orcamento']))
        for campo in ('soltos', 'arestas_multiplas', 'faces_degeneradas', 'uv_fora', 'modificadores'):
            if r[campo]:
                problemas.append('%s: %s = %d' % (r['nome'], campo, r[campo]))
        if r['camadas_uv'] != 1 or r['escala'] != (1.0, 1.0, 1.0) or r['rotacao'] != (0.0, 0.0, 0.0):
            problemas.append('%s: UV ou transformações fora do padrão' % r['nome'])
    return relatorio, problemas


def exporta():
    """Revisa e grava os dois .glb. Não exporta se a revisão achar problema."""
    relatorio, problemas = revisa()
    if problemas:
        raise RuntimeError('Revisão reprovou: ' + '; '.join(problemas))
    return dict(
        revisao=relatorio,
        pecas=C.exporta(_pecas(), os.path.join(MODELOS, 'pecas-dark-fantasy.glb')),
        moldura=C.exporta([bpy.data.objects[MOLDURA]], os.path.join(MODELOS, 'tabuleiro-dark-fantasy.glb')),
    )


def limpa():
    """Tira da cena o que só serve durante a produção."""
    for o in list(bpy.data.objects):
        if o.name.startswith('TMP_'):
            _apaga(o)
    for img in list(bpy.data.images):
        if img.name.endswith(('_Rug', '_Metal', '_AO', '_Quinas')) or img.name.startswith('TMP_'):
            bpy.data.images.remove(img)
    for mat in list(bpy.data.materials):
        if mat.name.startswith(('MAT_Proc_', 'MAT_Tmp_')):
            bpy.data.materials.remove(mat)
    for malha in list(bpy.data.meshes):
        if malha.users == 0:
            bpy.data.meshes.remove(malha)


def tudo():
    pecas()
    moldura()
    ambiente()
    resultado = exporta()
    limpa()
    return resultado
