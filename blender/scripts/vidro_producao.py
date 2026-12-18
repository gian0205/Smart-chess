"""Roteiro de produção do xadrez de vidro: das malhas até os arquivos que o site carrega.

No console de Python do Blender, com blender/xadrez-vidro.blend aberto:

    import sys
    sys.path.insert(0, r"C:\\smartchess\\blender\\scripts")
    import vidro_producao as V
    V.tudo()

`tudo` refaz as peças (malha, UV e textura de espessura) e o tabuleiro, revisa e exporta. Também
dá para rodar por partes: V.pecas(), V.tabuleiro(), V.ambiente(), V.previa(), V.exporta(), V.limpa().
Os modelos (.glb) e o ambiente (.hdr) ficam em public/models. A textura de espessura (PNG) fica
em blender/texturas, fora do Git: este roteiro a refaz.
"""
import math
import os

import bpy

import vidro_materiais as VM
import vidro_pecas as P
import vidro_tabuleiro as T
import xadrez_cena as C
import xadrez_kit as K
import xadrez_materiais as M

RAIZ = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
TEXTURAS = os.path.join(RAIZ, 'blender', 'texturas')
MODELOS = os.path.join(RAIZ, 'public', 'models')

# Orçamento de triângulos (jogo para a web: 32 peças e o tabuleiro na tela ao mesmo tempo).
ORCAMENTO = {'Peao': 2500, 'Torre': 5000, 'Cavalo': 5000, 'Bispo': 5000, 'Dama': 5000, 'Rei': 5000}
ORCAMENTO_TABULEIRO = 6000
TABULEIRO = 'SM_Vidro_Tabuleiro'
FILEIRA_Y = -8.8        # a fila das peças fica fora do quadro da câmera do jogo
PASSO_X = 1.5
# Quinas com mais que isto ficam vivas: é o que faz os chanfros e as facetas brilharem.
ANGULO_VIVO = 30.0
POSICAO = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR'
LETRAS = {'p': 'Peao', 'r': 'Torre', 'n': 'Cavalo', 'b': 'Bispo', 'q': 'Dama', 'k': 'Rei'}


def colecoes():
    raiz = K.colecao('COL_Vidro')
    return {n: K.colecao(n, raiz) for n in ('COL_Vidro_Pecas', 'COL_Vidro_Tabuleiro', 'COL_Vidro_Lookdev')}


def _pecas():
    return [bpy.data.objects[P.NOMES[n]] for n in P.ORDEM]


# Giro do ambiente na prévia que repete o do site (ver `ambiente`).
GIRO_DO_SITE = 54.4


def _nomeia_malha(obj):
    """A malha leva o nome do objeto; se uma versão anterior ainda o tiver, perde o nome."""
    velha = bpy.data.meshes.get(obj.name)
    if velha is not None and velha is not obj.data:
        velha.name = 'TMP_' + obj.name
    obj.data.name = obj.name


def _apaga(obj):
    dados = obj.data
    bpy.data.objects.remove(obj, do_unlink=True)
    if dados is not None and dados.users == 0 and isinstance(dados, bpy.types.Mesh):
        bpy.data.meshes.remove(dados)


def materiais_pecas(esp=None):
    """Os dois acabamentos do arquivo exportado: corpo polido e detalhe fosco (o site troca por lado)."""
    tinta, alcance = (0.84, 0.92, 0.95), 1.0
    return [
        VM.vidro('MAT_Vidro_Corpo', rug=0.04, tinta=tinta, alcance=alcance, espessura=esp if esp else 0.3),
        VM.vidro('MAT_Vidro_Detalhe', rug=0.45, tinta=tinta, alcance=alcance, espessura=esp if esp else 0.3),
    ]


def materiais_tabuleiro():
    return [
        VM.vidro('MAT_Vidro_Placa', rug=0.02, tinta=(0.80, 0.93, 0.88), alcance=2.0, espessura=T.ESP),
        VM.vidro('MAT_Vidro_Aresta', cor=(0.78, 0.93, 0.86), rug=0.22, tinta=(0.35, 0.72, 0.55), alcance=0.8, espessura=0.6),
        VM.opaco('MAT_Vidro_Base', (0.035, 0.038, 0.045), rug=0.42),
        VM.opaco('MAT_Vidro_Aco', (0.72, 0.74, 0.77), rug=0.22, metal=1.0),
    ]


def monta(nomes=None):
    """(Re)constrói as peças pedidas e as põe em fila na frente do tabuleiro."""
    cols = colecoes()
    mats = [bpy.data.materials.get(n) for n in ('MAT_Vidro_Corpo', 'MAT_Vidro_Detalhe')]
    if not all(mats):
        mats = materiais_pecas()
    out = []
    for nome in nomes or P.ORDEM:
        bm = K.novo()
        P.DESENHOS[nome](bm)
        obj = K.fecha(bm, P.NOMES[nome], cols['COL_Vidro_Pecas'], mats, angulo_vivo=ANGULO_VIVO)
        _nomeia_malha(obj)
        i = P.ORDEM.index(nome)
        obj.location = ((i - (len(P.ORDEM) - 1) / 2) * PASSO_X, FILEIRA_Y, 0.0)
        out.append(K.confere(obj))
    return out


def pecas():
    """As seis peças: malha, UV num atlas só e a textura de espessura do vidro."""
    monta()
    objs = _pecas()
    uv = K.abre_uv(objs, brilho=-1)
    esp, bake = VM.espessura(objs, pasta=TEXTURAS)
    materiais_pecas(esp)
    return dict(uv=uv, **bake)


def tabuleiro():
    """O tabuleiro: placa de vidro, base e botões de aço. Sem textura, então sem UV."""
    cols = colecoes()
    bm = K.novo()
    T.unidade(bm)
    obj = K.fecha(bm, TABULEIRO, cols['COL_Vidro_Tabuleiro'], materiais_tabuleiro(), angulo_vivo=ANGULO_VIVO)
    _nomeia_malha(obj)
    while obj.data.uv_layers:
        obj.data.uv_layers.remove(obj.data.uv_layers[0])
    for nome in ('uv_feito',):
        attr = obj.data.attributes.get(nome)
        if attr is not None:
            obj.data.attributes.remove(attr)
    return K.confere(obj)


def ambiente():
    """O estúdio em HDR que ilumina a cena no site, e a prévia dele no Blender."""
    img = VM.ambiente(os.path.join(MODELOS, 'ambiente-vidro.hdr'))
    # A prévia fica como a vista das brancas no site: lá a luz de azimute az chega do ângulo
    # 90° + az + ENV_TURN (−144,4°) = az − 54,4° em volta do tabuleiro.
    M.mundo(img, 1.0, math.radians(GIRO_DO_SITE), espelho=False)
    return img


# ---------------------------------------------------------------- prévia


def _casas():
    """Plano com as casas, debaixo da placa: faz as vezes do desenho que o site põe ali."""
    nome = 'SM_Lookdev_Casas'
    velho = bpy.data.objects.get(nome)
    if velho is not None:
        _apaga(velho)
    m = T.MEIO
    malha = bpy.data.meshes.new(nome)
    malha.from_pydata([(-m, -m, -T.ESP), (m, -m, -T.ESP), (m, m, -T.ESP), (-m, m, -T.ESP)], [], [(0, 1, 2, 3)])
    obj = bpy.data.objects.new(nome, malha)
    colecoes()['COL_Vidro_Lookdev'].objects.link(obj)
    g = M.Grafo('MAT_Lookdev_Casas')
    co = g.no('ShaderNodeTexCoord').outputs['Object']
    xadrez = g.no('ShaderNodeTexChecker')
    g.liga(xadrez.inputs['Vector'], co)
    xadrez.inputs['Scale'].default_value = 1.0
    xadrez.inputs['Color1'].default_value = (0.047, 0.066, 0.094, 1.0)    # casas escuras: a1 é escura
    xadrez.inputs['Color2'].default_value = (0.70, 0.78, 0.82, 1.0)
    sep = g.no('ShaderNodeSeparateXYZ')
    g.liga(sep.inputs[0], co)
    fora = g.f('MAXIMUM', g.f('ABSOLUTE', sep.outputs[0]), g.f('ABSOLUTE', sep.outputs[1]))
    cor = g.mist(g.f('GREATER_THAN', fora, 4.0), xadrez.outputs['Color'], (0.30, 0.36, 0.40))
    p = g.no('ShaderNodeBsdfPrincipled')
    g.liga(p.inputs['Base Color'], cor)
    p.inputs['Roughness'].default_value = 0.6
    # A prévia é traçada sem cáusticas, e sem elas a luz não atravessa a placa: as casas ganham
    # um brilho próprio para aparecerem como no site.
    g.liga(p.inputs['Emission Color'], cor)
    p.inputs['Emission Strength'].default_value = 0.55
    s = g.no('ShaderNodeOutputMaterial')
    g.nt.links.new(p.outputs[0], s.inputs[0])
    malha.materials.append(g.mat)
    return obj


def _lado(nome, corpo, detalhe):
    return [VM.vidro('MAT_Lookdev_%s_Corpo' % nome, **corpo), VM.vidro('MAT_Lookdev_%s_Detalhe' % nome, **detalhe)]


def previa():
    """Monta a posição inicial sobre o tabuleiro, com os dois lados como o site os pinta, e a câmera do jogo."""
    col = colecoes()['COL_Vidro_Lookdev']
    for o in list(col.objects):
        if o.name.startswith('LD_'):
            bpy.data.objects.remove(o, do_unlink=True)
    _casas()
    lados = {
        'w': _lado('Branca', dict(cor=(0.93, 0.96, 1.0), rug=0.5, transmissao=0.72, tinta=(0.9, 0.95, 1.0), alcance=1.5),
                   dict(cor=(1.0, 1.0, 1.0), rug=0.03, tinta=(0.9, 0.95, 1.0), alcance=1.5)),
        'b': _lado('Preta', dict(cor=(1.0, 1.0, 1.0), rug=0.04, tinta=(0.16, 0.19, 0.24), alcance=0.22),
                   dict(cor=(0.8, 0.82, 0.86), rug=0.45, tinta=(0.16, 0.19, 0.24), alcance=0.22)),
    }
    for linha, fileira in enumerate(POSICAO.split('/')):
        coluna = 0
        for ch in fileira:
            if ch.isdigit():
                coluna += int(ch)
                continue
            lado = 'w' if ch.isupper() else 'b'
            fonte = bpy.data.objects[P.NOMES[LETRAS[ch.lower()]]]
            o = bpy.data.objects.new('LD_%s_%s%d' % (fonte.name[9:], 'abcdefgh'[coluna], 8 - linha), fonte.data)
            col.objects.link(o)
            o.location = (coluna - 3.5, 3.5 - linha, 0.0)
            # O cavalo olha para o adversário (no arquivo o focinho aponta para +X).
            if ch.lower() == 'n':
                o.rotation_euler = (0.0, 0.0, math.pi / 2 if lado == 'w' else -math.pi / 2)
            for i, slot in enumerate(o.material_slots):
                slot.link = 'OBJECT'
                slot.material = lados[lado][i]
            coluna += 1
    # Câmera do jogo: a vista inicial do site (alpha = -90°, beta = 0,78, raio 17,2, campo de 0,7 rad).
    cam = bpy.data.objects.get('CAM_Vidro_Jogo')
    if cam is None:
        cam = bpy.data.objects.new('CAM_Vidro_Jogo', bpy.data.cameras.new('CAM_Vidro_Jogo'))
        col.objects.link(cam)
    beta, raio, alvo = 0.78, 17.2, -0.35
    cam.location = (0.0, -raio * math.sin(beta), alvo + raio * math.cos(beta))
    cam.rotation_euler = (beta, 0.0, 0.0)
    cam.data.sensor_fit = 'VERTICAL'
    cam.data.angle_y = 0.7
    cena = bpy.context.scene
    cena.camera = cam
    cena.render.resolution_x = cena.render.resolution_y = 1024
    _cycles(cena)
    return len([o for o in col.objects if o.name.startswith('LD_')])


def _cycles(cena, amostras=96):
    """Vidro pede traçado de raios: a prévia é no Cycles, com saltos de sobra para atravessar as peças."""
    cena.render.engine = 'CYCLES'
    c = cena.cycles
    c.samples = amostras
    c.use_denoising = True
    c.max_bounces = 16
    c.transmission_bounces = 16
    c.glossy_bounces = 8
    c.transparent_max_bounces = 16
    c.caustics_reflective = False
    c.caustics_refractive = False
    try:
        c.device = 'GPU'    # só vale se a placa estiver ligada nas preferências; senão o Cycles usa a CPU
    except TypeError:
        pass


# ---------------------------------------------------------------- revisão e exportação


def revisa():
    """Auditoria antes de exportar: devolve (relatório, problemas)."""
    relatorio, problemas = [], []
    for n in P.ORDEM:
        obj = bpy.data.objects[P.NOMES[n]]
        r = C.revisa(obj, ORCAMENTO[n])
        r.update({k: v for k, v in K.confere(obj).items() if k in ('abertas', 'cascas', 'altura', 'raio')})
        relatorio.append(r)
        if r['abertas']:
            problemas.append('%s: %d arestas abertas (o vidro precisa de cascas fechadas)' % (r['nome'], r['abertas']))
        if r['uv_fora'] or r['camadas_uv'] != 1:
            problemas.append('%s: UV fora do padrão' % r['nome'])
    relatorio.append(_revisa_tabuleiro(bpy.data.objects[TABULEIRO]))
    for r in relatorio:
        if not r['dentro_do_orcamento']:
            problemas.append('%s: %d triângulos (limite %d)' % (r['nome'], r['tris'], r['orcamento']))
        for campo in ('soltos', 'arestas_multiplas', 'faces_degeneradas', 'modificadores'):
            if r[campo]:
                problemas.append('%s: %s = %d' % (r['nome'], campo, r[campo]))
        if r['escala'] != (1.0, 1.0, 1.0) or r['rotacao'] != (0.0, 0.0, 0.0):
            problemas.append('%s: transformações fora do padrão' % r['nome'])
    return relatorio, problemas


def _revisa_tabuleiro(obj):
    c = K.confere(obj)
    return dict(
        nome=obj.name, tris=c['tris'], orcamento=ORCAMENTO_TABULEIRO, dentro_do_orcamento=c['tris'] <= ORCAMENTO_TABULEIRO,
        soltos=c['soltos'], arestas_multiplas=c['multiplas'], faces_degeneradas=0, abertas=c['abertas'], cascas=c['cascas'],
        materiais=[m.name for m in obj.data.materials], camadas_uv=len(obj.data.uv_layers),
        escala=tuple(round(v, 4) for v in obj.scale), rotacao=tuple(round(v, 4) for v in obj.rotation_euler),
        topo_z=round(max(v.co.z for v in obj.data.vertices), 4), modificadores=len(obj.modifiers),
    )


def exporta():
    """Revisa e grava os dois .glb. Não exporta se a revisão achar problema."""
    relatorio, problemas = revisa()
    if problemas:
        raise RuntimeError('Revisão reprovou: ' + '; '.join(problemas))
    return dict(
        revisao=relatorio,
        pecas=C.exporta(_pecas(), os.path.join(MODELOS, 'pecas-vidro.glb')),
        tabuleiro=C.exporta([bpy.data.objects[TABULEIRO]], os.path.join(MODELOS, 'tabuleiro-vidro.glb')),
    )


def limpa():
    """Tira da cena o que só serve durante a produção."""
    for o in list(bpy.data.objects):
        if o.name.startswith('TMP_'):
            _apaga(o)
    for mat in list(bpy.data.materials):
        if mat.name.startswith('MAT_Tmp_'):
            bpy.data.materials.remove(mat)
    for malha in list(bpy.data.meshes):
        if malha.users == 0:
            bpy.data.meshes.remove(malha)


def tudo():
    pecas()
    tabuleiro()
    ambiente()
    previa()
    resultado = exporta()
    limpa()
    return resultado
