# -*- coding: utf-8 -*-
"""Ferramentas para gerar o jogo de xadrez dark fantasy no Blender (bmesh).

Convenções: Z para cima, 1 unidade = 1 casa do tabuleiro, origem de cada peça no centro da
base. Toda malha tem três materiais, nesta ordem: 0 corpo, 1 adorno, 2 brilho.

Cada forma já nasce com UV (faixas retas nas partes torneadas) ou com as costuras marcadas
(o resto é aberto depois por `abre_uv`). Tudo é fechado (sem buracos), para a oclusão e as
normais saírem certas no bake.
"""
import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector

CORPO, ADORNO, BRILHO = 0, 1, 2
TAU = math.tau


# ---------------------------------------------------------------- malha


def novo():
    """bmesh vazio já com as camadas usadas pelas formas."""
    bm = bmesh.new()
    bm.loops.layers.uv.new('UVMap')
    bm.faces.layers.int.new('uv_feito')
    return bm


def _camadas(bm):
    return bm.loops.layers.uv.active, bm.faces.layers.int['uv_feito']


def pose(origem, z, x=None):
    """Matriz com o Z local apontando para `z` e o X local o mais perto possível de `x`."""
    z = Vector(z).normalized()
    x = Vector(x) if x is not None else (Vector((0, 0, 1)) if abs(z.z) < 0.9 else Vector((1, 0, 0)))
    x = (x - z * x.dot(z)).normalized()
    y = z.cross(x)
    m = Matrix((x, y, z)).transposed().to_4x4()
    m.translation = Vector(origem)
    return m


def gira(v, ang):
    """Gira um ponto em volta do eixo Z."""
    c, s = math.cos(ang), math.sin(ang)
    return Vector((v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]))


# ---------------------------------------------------------------- perfil torneado


class Perfil:
    """Perfil (raio, altura) de uma peça torneada, desenhado de baixo para cima por fora.

    Cada ponto guarda o material do trecho que chega nele e se é um canto vivo (que ganha
    chanfro em `pontos`).
    """

    def __init__(self, r=0.0, z=0.0, mat=CORPO):
        self.p = [(r, z, True, mat)]
        self.mat = mat

    @property
    def fim(self):
        return self.p[-1][0], self.p[-1][1]

    def usa(self, mat):
        self.mat = mat
        return self

    def ate(self, r, z, vivo=True):
        """Linha reta até (r, z). Canto `vivo` ganha chanfro em `pontos`."""
        self.p.append((r, z, vivo, self.mat))
        return self

    def bez(self, c, fim, n=5, vivo=True):
        """Curva (Bézier quadrática) até `fim`, puxada pelo ponto de controle `c`."""
        p0 = self.fim
        for i in range(1, n + 1):
            t = i / n
            a, b, d = (1 - t) ** 2, 2 * t * (1 - t), t * t
            self.p.append((a * p0[0] + b * c[0] + d * fim[0], a * p0[1] + b * c[1] + d * fim[1], vivo and i == n, self.mat))
        return self

    def bez3(self, c1, c2, fim, n=7, vivo=True):
        """Curva (Bézier cúbica) até `fim`."""
        p0 = self.fim
        for i in range(1, n + 1):
            t = i / n
            a, b, c, d = (1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3
            self.p.append((
                a * p0[0] + b * c1[0] + c * c2[0] + d * fim[0],
                a * p0[1] + b * c1[1] + c * c2[1] + d * fim[1],
                vivo and i == n,
                self.mat,
            ))
        return self

    def conta(self, salto, altura, n=5, vivo=False):
        """Meia-cana para fora (anel em relevo): volta ao mesmo raio, `altura` acima."""
        r0, z0 = self.fim
        for i in range(1, n + 1):
            t = math.pi * i / n
            self.p.append((r0 + salto * math.sin(t), z0 + altura * (1 - math.cos(t)) / 2, vivo and i == n, self.mat))
        return self

    def arco(self, cz, raio, a0, a1, n=8, vivo=True):
        """Arco de círculo com centro no eixo, na altura `cz`, do ângulo a0 ao a1 (graus; 90 = polo de cima)."""
        for i in range(n + 1):
            a = math.radians(a0 + (a1 - a0) * i / n)
            r = max(raio * math.cos(a), 0.0)
            z = cz + raio * math.sin(a)
            if i == 0 and math.hypot(r - self.fim[0], z - self.fim[1]) < 1e-6:
                continue
            self.p.append((r, z, vivo and i in (0, n), self.mat))
        return self

    def pontos(self, chanfro=0.01, angulo=28.0):
        """Lista (r, z, material) com os cantos vivos chanfrados."""
        src = self.p
        out = [(src[0][0], src[0][1], src[0][3])]
        lim = math.radians(angulo)
        for i in range(1, len(src) - 1):
            r, z, vivo, mat = src[i]
            a = Vector((r - src[i - 1][0], z - src[i - 1][1]))
            b = Vector((src[i + 1][0] - r, src[i + 1][1] - z))
            prox = src[i + 1][3]
            if not vivo or chanfro <= 0 or r < 1e-6 or a.length < 1e-6 or b.length < 1e-6 or a.angle(b) < lim:
                out.append((r, z, mat))
                continue
            c = min(chanfro, a.length * 0.35, b.length * 0.35)
            pa = Vector((r, z)) - a.normalized() * c
            pb = Vector((r, z)) + b.normalized() * c
            out.append((pa.x, pa.y, mat))
            out.append((pb.x, pb.y, prox if mat == BRILHO else mat))
        out.append((src[-1][0], src[-1][1], src[-1][3]))
        return out

    def raio_em(self, z):
        """Raio do perfil (sem chanfro) na altura z; serve para encostar detalhes na superfície."""
        melhor = 0.0
        for (r0, z0, _, _), (r1, z1, _, _) in zip(self.p, self.p[1:]):
            lo, hi = min(z0, z1), max(z0, z1)
            if lo - 1e-9 <= z <= hi + 1e-9 and hi - lo > 1e-9:
                t = (z - z0) / (z1 - z0)
                melhor = max(melhor, r0 + (r1 - r0) * t)
        return melhor


def torno(bm, pts, lados=32, fase=0.0, vivo=False, fechado=False):
    """Gira o perfil `pts` [(r, z, material)] em volta do eixo Z. UV em faixa reta."""
    uv, feito = _camadas(bm)
    angs = [fase + TAU * k / lados for k in range(lados)]
    aneis = []
    for r, z, _ in pts:
        if r < 1e-6:
            aneis.append([bm.verts.new((0.0, 0.0, z))])
        else:
            aneis.append([bm.verts.new((r * math.cos(a), r * math.sin(a), z)) for a in angs])
    n = len(pts)
    pares = [(i, i + 1) for i in range(n - 1)] + ([(n - 1, 0)] if fechado else [])
    s = [0.0]
    area = 0.0
    for i, j in pares:
        d = math.hypot(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1])
        s.append(s[-1] + d)
        area += d * (pts[i][0] + pts[j][0]) / 2
    larg = TAU * area / max(s[-1], 1e-9)
    for idx, (i, j) in enumerate(pares):
        A, B = aneis[i], aneis[j]
        mat = pts[j][2]
        v0, v1 = s[idx], s[idx + 1]
        if len(A) == 1 and len(B) == 1:
            continue
        for k in range(lados):
            k2 = (k + 1) % lados
            u0, u1 = larg * k / lados, larg * (k + 1) / lados
            if len(A) == 1:
                f = bm.faces.new((A[0], B[k2], B[k]))
                uvs = (((u0 + u1) / 2, v0), (u1, v1), (u0, v1))
            elif len(B) == 1:
                f = bm.faces.new((A[k], A[k2], B[0]))
                uvs = ((u0, v0), (u1, v0), ((u0 + u1) / 2, v1))
            else:
                f = bm.faces.new((A[k], A[k2], B[k2], B[k]))
                uvs = ((u0, v0), (u1, v0), (u1, v1), (u0, v1))
            f.material_index = mat
            f[feito] = 1
            for loop, c in zip(f.loops, uvs):
                loop[uv].uv = c
        for k in ([0] if not vivo else range(lados)):
            if len(A) > 1 and len(B) > 1:
                e = bm.edges.get((A[k], B[k]))
            else:
                e = bm.edges.get((A[0], B[k])) if len(A) == 1 else bm.edges.get((A[k], B[0]))
            if e:
                if k == 0:
                    e.seam = True
                if vivo:
                    e.smooth = False
    return aneis


def anel(bm, raio, grosso, z, lados=32, n=8, mat=ADORNO, achat=1.0):
    """Anel (toro) deitado na altura z."""
    pts = [(raio + grosso * math.cos(TAU * i / n), z + grosso * achat * math.sin(TAU * i / n), mat) for i in range(n)]
    return torno(bm, pts, lados, fechado=True)


def faixa(bm, pts, x0, x1, trechos=1):
    """Estica o perfil [(r, z, material)] ao longo do X, de x0 a x1, com o perfil virado para -Y.

    UV em faixas retas, uma ilha por trecho (faixas compridas demais não cabem bem no atlas).
    """
    uv, feito = _camadas(bm)
    xs = [x0 + (x1 - x0) * i / trechos for i in range(trechos + 1)]
    cols = [[bm.verts.new((x, -r, z)) for r, z, _ in pts] for x in xs]
    s = [0.0]
    for (r0, z0, _), (r1, z1, _) in zip(pts, pts[1:]):
        s.append(s[-1] + math.hypot(r1 - r0, z1 - z0))
    for t in range(trechos):
        A, B = cols[t], cols[t + 1]
        larg = xs[t + 1] - xs[t]
        for i in range(len(pts) - 1):
            f = bm.faces.new((A[i], B[i], B[i + 1], A[i + 1]))
            f.material_index = pts[i + 1][2]
            f[feito] = 1
            for loop, c in zip(f.loops, ((0.0, s[i]), (larg, s[i]), (larg, s[i + 1]), (0.0, s[i + 1]))):
                loop[uv].uv = c
    return cols


def move(grupos, vetor):
    """Desloca os vértices devolvidos por uma forma (lista de anéis ou lista de vértices)."""
    d = Vector(vetor)
    vs = set()
    for g in grupos:
        vs.update(g if isinstance(g, (list, tuple)) else [g])
    for v in vs:
        v.co += d


# ---------------------------------------------------------------- tubos, espinhos e lâminas


def tubo(bm, caminho, raios, lados=6, mat=CORPO, achat=1.0, cima=None, tampa0=True, tampa1=True, vivo=None, giro=0.0):
    """Varre um polígono de `lados` lados pelo caminho. Raio 0 vira ponta.

    `achat` < 1 achata a seção na direção perpendicular a `cima` (lâminas e espinhos chatos).
    """
    uv, feito = _camadas(bm)
    pts = [Vector(p) for p in caminho]
    n = len(pts)
    tans = [(pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized() for i in range(n)]
    ref = Vector(cima) if cima is not None else (Vector((0, 0, 1)) if abs(tans[0].z) < 0.9 else Vector((1, 0, 0)))
    nrm = ref
    angs = [giro + TAU * k / lados for k in range(lados)]
    aneis = []
    for i in range(n):
        t = tans[i]
        nrm = nrm - t * nrm.dot(t)
        if nrm.length < 1e-6:
            nrm = t.orthogonal()
        nrm = nrm.normalized()
        bi = t.cross(nrm)
        r = raios[i]
        if r < 1e-6:
            aneis.append([bm.verts.new(pts[i])])
        else:
            aneis.append([bm.verts.new(pts[i] + (nrm * math.cos(a) + bi * (math.sin(a) * achat)) * r) for a in angs])
    s = [0.0]
    for i in range(1, n):
        s.append(s[-1] + (pts[i] - pts[i - 1]).length)
    larg = TAU * (sum(raios) / n) * (0.5 + 0.5 * achat)
    for i in range(n - 1):
        A, B = aneis[i], aneis[i + 1]
        if len(A) == 1 and len(B) == 1:
            continue
        for k in range(lados):
            k2 = (k + 1) % lados
            u0, u1 = larg * k / lados, larg * (k + 1) / lados
            if len(A) == 1:
                f = bm.faces.new((A[0], B[k2], B[k]))
                uvs = (((u0 + u1) / 2, s[i]), (u1, s[i + 1]), (u0, s[i + 1]))
            elif len(B) == 1:
                f = bm.faces.new((A[k], A[k2], B[0]))
                uvs = ((u0, s[i]), (u1, s[i]), ((u0 + u1) / 2, s[i + 1]))
            else:
                f = bm.faces.new((A[k], A[k2], B[k2], B[k]))
                uvs = ((u0, s[i]), (u1, s[i]), (u1, s[i + 1]), (u0, s[i + 1]))
            f.material_index = mat
            f[feito] = 1
            for loop, c in zip(f.loops, uvs):
                loop[uv].uv = c
            if vivo:
                for e in f.edges:
                    e.smooth = False
    for ring, ativo, inverte in ((aneis[0], tampa0, True), (aneis[-1], tampa1, False)):
        if ativo and len(ring) > 2:
            f = bm.faces.new(list(reversed(ring)) if inverte else ring)
            f.material_index = mat
            for e in f.edges:
                e.seam = True
                e.smooth = False
    return aneis


def espinho(bm, base, ponta, raio, lados=5, mat=ADORNO, curva=None, achat=1.0, cima=None, n=1):
    """Espinho da base à ponta. `curva` desloca o meio do caminho (espinho torto)."""
    base, ponta = Vector(base), Vector(ponta)
    if curva is None:
        caminho, raios = [base, ponta], [raio, 0.0]
    else:
        meio = (base + ponta) / 2 + Vector(curva)
        caminho, raios = [], []
        passos = max(n, 3)
        for i in range(passos + 1):
            t = i / passos
            caminho.append(base * (1 - t) ** 2 + meio * (2 * t * (1 - t)) + ponta * t * t)
            raios.append(raio * (1 - t) ** 0.8)
        raios[-1] = 0.0
    return tubo(bm, caminho, raios, lados, mat, achat=achat, cima=cima, tampa1=False, vivo=lados <= 6)


def gema(bm, centro, eixo, raio, sobe, desce, lados=6, mat=BRILHO, achat=1.0, cima=None):
    """Cristal de duas pontas ao longo de `eixo`."""
    c, e = Vector(centro), Vector(eixo).normalized()
    return tubo(bm, [c - e * desce, c, c + e * sobe], [0.0, raio, 0.0], lados, mat, achat=achat, cima=cima,
                tampa0=False, tampa1=False, vivo=True)


def bola(bm, centro, raio, mat=BRILHO, escala=(1, 1, 1), lados=10, aneis=6, matriz=None):
    """Elipsoide (olhos, contas, pérolas)."""
    uv, feito = _camadas(bm)
    m = Matrix.Translation(Vector(centro)) @ (matriz.to_4x4() if matriz is not None else Matrix.Identity(4)) @ Matrix.Diagonal((*escala, 1.0))
    r = bmesh.ops.create_uvsphere(bm, u_segments=lados, v_segments=aneis, radius=raio, matrix=m, calc_uvs=True)
    faces = {f for v in r['verts'] for f in v.link_faces}
    for f in faces:
        f.material_index = mat
        f[feito] = 1
        for loop in f.loops:
            loop[uv].uv = loop[uv].uv * (raio * 3.0)
    return r['verts']


# ---------------------------------------------------------------- prismas


def _area(contorno):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(contorno, contorno[1:] + contorno[:1])) / 2


def _recua(contorno, d):
    """Contorno encolhido de `d` (cada vértice anda pela bissetriz)."""
    n = len(contorno)
    out = []
    for i in range(n):
        p = Vector(contorno[i])
        a = (p - Vector(contorno[i - 1])).normalized()
        b = (Vector(contorno[(i + 1) % n]) - p).normalized()
        n1 = Vector((a.y, -a.x))
        n2 = Vector((b.y, -b.x))
        k = 1 + n1.dot(n2)
        desloc = (n1 + n2) / k if k > 0.2 else (n1 + n2) * 0.5
        out.append(p - desloc * d)
    return out


def prisma(bm, contorno, altura, matriz=None, mat=CORPO, chanfro=0.0, afina=1.0, base=True, centro=None, duplo=False):
    """Sobe o contorno 2D (no XY local) até `altura` no Z local.

    `chanfro` quebra a quina de cima (e a de baixo, com `duplo`); `afina` < 1 estreita o topo
    em volta de `centro`.
    """
    pts = [Vector((p[0], p[1])) for p in contorno]
    if _area(pts) < 0:
        pts.reverse()
    m = matriz if matriz is not None else Matrix.Identity(4)
    c = Vector(centro) if centro is not None else sum(pts, Vector((0, 0))) / len(pts)
    topo_pts = [c + (p - c) * afina for p in pts]
    niveis = []
    if chanfro > 0 and duplo:
        niveis += [(_recua(pts, chanfro), 0.0), (pts, chanfro)]
    else:
        niveis.append((pts, 0.0))
    parede = len(niveis) - 1
    if chanfro > 0:
        niveis += [(topo_pts, altura - chanfro), (_recua(topo_pts, chanfro), altura)]
    else:
        niveis.append((topo_pts, altura))
    aneis = [[bm.verts.new(m @ Vector((p.x, p.y, z))) for p in ps] for ps, z in niveis]
    n = len(pts)
    for i in range(len(aneis) - 1):
        A, B = aneis[i], aneis[i + 1]
        for k in range(n):
            k2 = (k + 1) % n
            f = bm.faces.new((A[k], A[k2], B[k2], B[k]))
            f.material_index = mat
        if i == parede:
            # A parede abre numa faixa: costura numa aresta vertical, no pé e na quina de cima.
            bm.edges.get((A[0], B[0])).seam = True
            for k in range(n):
                bm.edges.get((B[k], B[(k + 1) % n])).seam = True
                bm.edges.get((A[k], A[(k + 1) % n])).seam = True
    topo = bm.faces.new(aneis[-1])
    topo.material_index = mat
    if base:
        f = bm.faces.new(list(reversed(aneis[0])))
        f.material_index = mat
    return aneis


def caixa(bm, a, b, mat=CORPO, matriz=None, chanfro=0.0):
    """Caixa entre os cantos a e b (no espaço local de `matriz`)."""
    x0, x1 = sorted((a[0], b[0]))
    y0, y1 = sorted((a[1], b[1]))
    z0, z1 = sorted((a[2], b[2]))
    m = (matriz if matriz is not None else Matrix.Identity(4)) @ Matrix.Translation((0, 0, z0))
    return prisma(bm, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], z1 - z0, m, mat, chanfro)


# ---------------------------------------------------------------- runas

# Traços de cada runa numa grade de x em [-1, 1] e y em [0, 4] (alfabeto futhark antigo).
RUNAS = [
    [((0, 0), (0, 4)), ((0, 2), (1, 3)), ((0, 3), (1, 4))],
    [((-1, 0), (-1, 4)), ((-1, 4), (1, 2.4)), ((1, 2.4), (1, 0))],
    [((-1, 0), (-1, 4)), ((-1, 3.2), (1, 2)), ((1, 2), (-1, 0.8))],
    [((-1, 0), (-1, 4)), ((-1, 4), (1, 3)), ((-1, 2.6), (1, 1.6))],
    [((-1, 0), (-1, 4)), ((-1, 4), (1, 3)), ((1, 3), (-1, 2)), ((-1, 2), (1, 0))],
    [((1, 4), (-1, 2)), ((-1, 2), (1, 0))],
    [((-1, 0), (1, 4)), ((-1, 4), (1, 0))],
    [((-1, 0), (-1, 4)), ((1, 0), (1, 4)), ((-1, 3), (1, 1))],
    [((0, 0), (0, 4)), ((-1, 3), (1, 1))],
    [((0, 0), (0, 4)), ((0, 4), (-1, 2.8)), ((0, 4), (1, 2.8))],
    [((0, 0), (0, 4)), ((0, 2), (-1, 4)), ((0, 2), (1, 4))],
    [((1, 4), (-1, 3)), ((-1, 3), (1, 1)), ((1, 1), (-1, 0))],
    [((-1, 0), (-1, 4)), ((1, 0), (1, 4)), ((-1, 4), (1, 2)), ((1, 4), (-1, 2))],
    [((0, 4), (-1, 2.6)), ((0, 4), (1, 2.6)), ((-1, 2.6), (1, 0)), ((1, 2.6), (-1, 0))],
    [((-1, 0), (-1, 4)), ((1, 0), (1, 4)), ((-1, 4), (1, 0)), ((-1, 0), (1, 4))],
    [((0, 0), (0, 4))],
]


def runa(bm, mapa, qual, largura, altura, traco, salto=0.004, fundo=0.004, mat=BRILHO):
    """Uma runa em relevo. `mapa(u, v, h)` leva (u, v) da runa e a altura h a um ponto 3D."""
    _, feito = _camadas(bm)
    for (x0, y0), (x1, y1) in RUNAS[qual % len(RUNAS)]:
        a = Vector((x0 * largura / 2, y0 * altura / 4))
        b = Vector((x1 * largura / 2, y1 * altura / 4))
        d = (b - a).normalized()
        a, b = a - d * traco * 0.3, b + d * traco * 0.3
        lado = Vector((-d.y, d.x)) * traco / 2
        quad = [a - lado, b - lado, b + lado, a + lado]
        if _area(quad) < 0:
            quad.reverse()
        de_fora = [bm.verts.new(mapa(p.x, p.y, salto)) for p in quad]
        de_dentro = [bm.verts.new(mapa(p.x, p.y, -fundo)) for p in quad]
        faces = [bm.faces.new(de_fora), bm.faces.new(list(reversed(de_dentro)))]
        for k in range(4):
            k2 = (k + 1) % 4
            faces.append(bm.faces.new((de_dentro[k], de_dentro[k2], de_fora[k2], de_fora[k])))
        for f in faces:
            f.material_index = mat
            f[feito] = 1


def runas_em_volta(bm, raio, z0, altura, quantas, semente, largura=None, traco=0.011, mat=BRILHO, fase=0.0):
    """Anel de runas numa faixa cilíndrica de raio `raio`, da altura z0 a z0 + altura."""
    rng = random.Random(semente)
    largura = largura or altura * 0.6
    for i in range(quantas):
        ang = fase + TAU * (i + 0.5) / quantas

        def mapa(u, v, h, ang=ang):
            a = ang + u / raio
            r = raio + h
            return Vector((r * math.cos(a), r * math.sin(a), z0 + v))

        runa(bm, mapa, rng.randrange(len(RUNAS)), largura, altura, traco, mat=mat)


# ---------------------------------------------------------------- superfície por seções (cavalo)


def _cr(p0, p1, p2, p3, t):
    """Catmull-Rom entre p1 e p2."""
    t2, t3 = t * t, t * t * t
    return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)


def secoes(estacoes, passos=3):
    """Interpola as estações (dicionários de números/tuplas) em seções mais finas."""
    chaves = estacoes[0].keys()
    n = len(estacoes)
    out = []
    for i in range(n - 1):
        e0, e1, e2, e3 = estacoes[max(i - 1, 0)], estacoes[i], estacoes[i + 1], estacoes[min(i + 2, n - 1)]
        for j in range(passos):
            t = j / passos
            s = {}
            for k in chaves:
                if isinstance(e1[k], (tuple, list)):
                    s[k] = tuple(_cr(e0[k][c], e1[k][c], e2[k][c], e3[k][c], t) for c in range(len(e1[k])))
                else:
                    s[k] = _cr(e0[k], e1[k], e2[k], e3[k], t)
            out.append(s)
    out.append(dict(estacoes[-1]))
    return out


def ponto_secao(s, ang, folga=0.0):
    """Ponto da seção `s` no ângulo `ang` (0 = linha de cima/dorso, pi = linha de baixo).

    A seção vai do ponto d (dorso) ao v (ventre) no plano XZ e tem meia-largura w em Y.
    td e tv estreitam a seção perto do dorso e do ventre; e é o expoente (2 = elipse).
    """
    d, v = Vector((s['d'][0], 0.0, s['d'][1])), Vector((s['v'][0], 0.0, s['v'][1]))
    eixo = d - v
    comp = eixo.length
    eixo.normalize()
    d, v = d + eixo * folga, v - eixo * folga
    e = s.get('e', 2.0)
    c, sn = math.cos(ang), math.sin(ang)
    cc = math.copysign(abs(c) ** (2 / e), c)
    ss = math.copysign(abs(sn) ** (2 / e), sn)
    larg = (s['w'] + folga) * ss * (1 - s.get('td', 0.0) * max(cc, 0.0) ** 1.5 - s.get('tv', 0.0) * max(-cc, 0.0) ** 1.5)
    p = v + (d - v) * ((cc + 1) / 2)
    return Vector((p.x, -larg, p.z))


def pele(bm, secs, voltas=20, mat=CORPO, ponta=None, tampa=True):
    """Superfície passando pelas seções (anéis de `voltas` pontos, 0 = dorso). `tampa` fecha o começo."""
    uv, feito = _camadas(bm)
    angs = [TAU * k / voltas for k in range(voltas)]
    aneis = [[bm.verts.new(ponto_secao(s, a)) for a in angs] for s in secs]
    centros = [sum((v.co for v in ring), Vector()) / voltas for ring in aneis]
    comp = [0.0]
    for i in range(1, len(aneis)):
        comp.append(comp[-1] + (centros[i] - centros[i - 1]).length)
    per = sum(sum((ring[k].co - ring[k - 1].co).length for k in range(voltas)) for ring in aneis) / len(aneis)
    for i in range(len(aneis) - 1):
        A, B = aneis[i], aneis[i + 1]
        for k in range(voltas):
            k2 = (k + 1) % voltas
            f = bm.faces.new((A[k], A[k2], B[k2], B[k]))
            f.material_index = mat
            f[feito] = 1
            u0, u1 = per * k / voltas, per * (k + 1) / voltas
            for loop, c in zip(f.loops, ((u0, comp[i]), (u1, comp[i]), (u1, comp[i + 1]), (u0, comp[i + 1]))):
                loop[uv].uv = c
        bm.edges.get((A[0], B[0])).seam = True
    if tampa:
        f = bm.faces.new(list(reversed(aneis[0])))
        f.material_index = mat
        for e in f.edges:
            e.seam = True
    if ponta is not None:
        tip = bm.verts.new(Vector((ponta[0], 0.0, ponta[1])))
        A = aneis[-1]
        fim = comp[-1] + (tip.co - centros[-1]).length
        for k in range(voltas):
            k2 = (k + 1) % voltas
            f = bm.faces.new((A[k], A[k2], tip))
            f.material_index = mat
            f[feito] = 1
            u0, u1 = per * k / voltas, per * (k + 1) / voltas
            for loop, c in zip(f.loops, ((u0, comp[-1]), (u1, comp[-1]), ((u0 + u1) / 2, fim))):
                loop[uv].uv = c
    else:
        f = bm.faces.new(aneis[-1])
        f.material_index = mat
        for e in f.edges:
            e.seam = True
    return aneis


def placa(bm, secs, abertura, colunas=8, folga=0.02, fundo=0.01, mat=ADORNO, crista=0.0):
    """Chapa de armadura sobre o dorso das seções, de -abertura a +abertura (radianos)."""
    _, feito = _camadas(bm)
    angs = [-abertura + 2 * abertura * k / colunas for k in range(colunas + 1)]
    meio = colunas // 2

    def linha(s, f):
        out = []
        for k, a in enumerate(angs):
            p = ponto_secao(s, a, f)
            if crista and k == meio and f > 0:
                d, v = Vector((s['d'][0], 0.0, s['d'][1])), Vector((s['v'][0], 0.0, s['v'][1]))
                p = p + (d - v).normalized() * crista
            out.append(bm.verts.new(p))
        return out

    fora = [linha(s, folga) for s in secs]
    dentro = [linha(s, -fundo) for s in secs]
    faces = []
    for i in range(len(secs) - 1):
        for k in range(colunas):
            faces.append(bm.faces.new((fora[i][k], fora[i][k + 1], fora[i + 1][k + 1], fora[i + 1][k])))
            faces.append(bm.faces.new((dentro[i][k], dentro[i + 1][k], dentro[i + 1][k + 1], dentro[i][k + 1])))
        for k in (0, colunas):
            quad = (fora[i][k], fora[i + 1][k], dentro[i + 1][k], dentro[i][k])
            faces.append(bm.faces.new(quad if k == 0 else tuple(reversed(quad))))
    for i, inverte in ((0, False), (len(secs) - 1, True)):
        for k in range(colunas):
            quad = (fora[i][k], dentro[i][k], dentro[i][k + 1], fora[i][k + 1])
            faces.append(bm.faces.new(tuple(reversed(quad)) if inverte else quad))
    for f in faces:
        f.material_index = mat
    # Costura em volta da face de fora: ela abre inteira, as bordas viram tiras.
    for i in range(len(secs)):
        for k in range(colunas + 1):
            if i < len(secs) - 1 and k in (0, colunas):
                bm.edges.get((fora[i][k], fora[i + 1][k])).seam = True
            if k < colunas and i in (0, len(secs) - 1):
                bm.edges.get((fora[i][k], fora[i][k + 1])).seam = True
    if crista:
        for i in range(len(secs) - 1):
            bm.edges.get((fora[i][meio], fora[i + 1][meio])).smooth = False
    return fora


def cinta(bm, secs, voltas=16, folga=0.012, fundo=0.006, mat=ADORNO):
    """Cinta (tira fechada em anel) em volta das seções dadas: focinheira, faixas do pescoço."""
    angs = [TAU * k / voltas for k in range(voltas)]
    fora = [[bm.verts.new(ponto_secao(s, a, folga)) for a in angs] for s in secs]
    dentro = [[bm.verts.new(ponto_secao(s, a, -fundo)) for a in angs] for s in secs]
    faces = []
    for i in range(len(secs) - 1):
        for k in range(voltas):
            k2 = (k + 1) % voltas
            faces.append(bm.faces.new((fora[i][k], fora[i][k2], fora[i + 1][k2], fora[i + 1][k])))
            faces.append(bm.faces.new((dentro[i][k], dentro[i + 1][k], dentro[i + 1][k2], dentro[i][k2])))
        bm.edges.get((fora[i][0], fora[i + 1][0])).seam = True
    for i, inverte in ((0, False), (len(secs) - 1, True)):
        for k in range(voltas):
            k2 = (k + 1) % voltas
            quad = (fora[i][k], dentro[i][k], dentro[i][k2], fora[i][k2])
            faces.append(bm.faces.new(tuple(reversed(quad)) if inverte else quad))
            bm.edges.get((fora[i][k], fora[i][k2])).seam = True
    for f in faces:
        f.material_index = mat
    return fora


def fatia(bm, raio_em, zc, inclinacao, espessura=0.02, folga=0.005, n=24, mat=BRILHO, azimute=0.0):
    """Fatia inclinada atravessando uma forma torneada (o corte do bispo): aparece por fora como um friso."""
    _, feito = _camadas(bm)
    t = math.tan(math.radians(inclinacao))
    normal = gira(Vector((math.sin(math.radians(inclinacao)), 0.0, math.cos(math.radians(inclinacao)))), azimute)
    cima, baixo = [], []
    for k in range(n):
        phi = TAU * k / n
        z = zc
        for _ in range(30):
            z = zc - t * raio_em(z) * math.cos(phi)
        r = raio_em(z) + folga
        p = gira(Vector((r * math.cos(phi), r * math.sin(phi), z)), azimute)
        cima.append(bm.verts.new(p + normal * espessura / 2))
        baixo.append(bm.verts.new(p - normal * espessura / 2))
    faces = [bm.faces.new(cima), bm.faces.new(list(reversed(baixo)))]
    for k in range(n):
        k2 = (k + 1) % n
        faces.append(bm.faces.new((baixo[k], baixo[k2], cima[k2], cima[k])))
    for f in faces:
        f.material_index = mat
        f[feito] = 1


# ---------------------------------------------------------------- acabamento


def _ilhas(bm):
    bm.faces.index_update()
    vistos = set()
    for f0 in bm.faces:
        if f0.index in vistos:
            continue
        vistos.add(f0.index)
        pilha, ilha = [f0], []
        while pilha:
            f = pilha.pop()
            ilha.append(f)
            for e in f.edges:
                for g in e.link_faces:
                    if g.index not in vistos:
                        vistos.add(g.index)
                        pilha.append(g)
        yield ilha


def acerta_normais(bm):
    """Todas as normais para fora, conferindo o volume de cada casca fechada."""
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    viradas = 0
    for ilha in _ilhas(bm):
        vol = 0.0
        for f in ilha:
            vs = [v.co for v in f.verts]
            for i in range(1, len(vs) - 1):
                vol += vs[0].dot(vs[i].cross(vs[i + 1]))
        if vol < 0:
            for f in ilha:
                f.normal_flip()
            viradas += 1
    return viradas


def colecao(nome, pai=None):
    col = bpy.data.collections.get(nome)
    if col is None:
        col = bpy.data.collections.new(nome)
        (pai or bpy.context.scene.collection).children.link(col)
    return col


def fecha(bm, nome, col, materiais, angulo_vivo=50.0):
    """Transforma o bmesh no objeto `nome` (substitui a malha se ele já existir)."""
    acerta_normais(bm)
    lim = math.radians(angulo_vivo)
    for f in bm.faces:
        f.smooth = True
    for e in bm.edges:
        if e.smooth and len(e.link_faces) == 2 and e.calc_face_angle(0.0) > lim:
            e.smooth = False
    me = bpy.data.meshes.new(nome)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.get(nome)
    if obj is None:
        obj = bpy.data.objects.new(nome, me)
    else:
        velha = obj.data
        obj.data = me
        if velha.users == 0:
            bpy.data.meshes.remove(velha)
        me.name = nome
    for c in list(obj.users_collection):
        if c is not col:
            c.objects.unlink(obj)
    if obj.name not in col.objects:
        col.objects.link(obj)
    for m in materiais:
        me.materials.append(m)
    # Normais pesadas pela área: os chanfros pegam o brilho e as faces grandes ficam planas.
    mod = obj.modifiers.new('normais', 'WEIGHTED_NORMAL')
    mod.keep_sharp = True
    mod.weight = 60
    with bpy.context.temp_override(object=obj, active_object=obj, selected_objects=[obj]):
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return obj


def confere(obj):
    """Números da malha para a revisão: triângulos, cascas abertas, arestas soltas."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    tris = sum(len(f.verts) - 2 for f in bm.faces)
    abertas = sum(1 for e in bm.edges if len(e.link_faces) == 1)
    multiplas = sum(1 for e in bm.edges if len(e.link_faces) > 2)
    soltos = sum(1 for v in bm.verts if not v.link_faces)
    mats = [0, 0, 0, 0]
    for f in bm.faces:
        mats[min(f.material_index, 3)] += len(f.verts) - 2
    ilhas = sum(1 for _ in _ilhas(bm))
    zs = [v.co.z for v in bm.verts]
    rs = [math.hypot(v.co.x, v.co.y) for v in bm.verts]
    bm.free()
    return dict(nome=obj.name, tris=tris, cascas=ilhas, abertas=abertas, multiplas=multiplas, soltos=soltos,
                tris_por_material=mats[:3], altura=round(max(zs) - min(zs), 3), z0=round(min(zs), 4), raio=round(max(rs), 3))


# ---------------------------------------------------------------- UV


def _seleciona(objs, quais):
    """Em modo de edição, seleciona só as faces em que `quais(face, camada_uv_feito)` é verdadeiro."""
    bpy.ops.mesh.select_all(action='DESELECT')
    for o in objs:
        bm = bmesh.from_edit_mesh(o.data)
        feito = bm.faces.layers.int.get('uv_feito')
        for f in bm.faces:
            if quais(f, feito):
                f.select_set(True)
        bm.select_flush_mode()
        bmesh.update_edit_mesh(o.data)


def abre_uv(objs, margem=0.004, brilho=BRILHO, giro='CARDINAL'):
    """Abre pelas costuras as faces que ainda não têm UV, iguala a densidade e empacota tudo num atlas.

    As faces que brilham não usam textura: os UVs delas vão para um canto.
    """
    vl = bpy.context.view_layer
    for o in vl.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    vl.objects.active = objs[0]
    ts = bpy.context.scene.tool_settings
    sync, modo = ts.use_uv_select_sync, tuple(ts.mesh_select_mode)
    ts.use_uv_select_sync = True
    ts.mesh_select_mode = (False, False, True)
    bpy.ops.object.mode_set(mode='EDIT')
    try:
        _seleciona(objs, lambda f, feito: f[feito] == 0 and f.material_index != brilho)
        bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=0.001)
        _seleciona(objs, lambda f, feito: f.material_index != brilho)
        bpy.ops.uv.average_islands_scale()
        bpy.ops.uv.pack_islands(rotate=True, rotate_method=giro, margin_method='FRACTION', margin=margem, shape_method='CONCAVE')
        for o in objs:
            bm = bmesh.from_edit_mesh(o.data)
            uv = bm.loops.layers.uv.active
            for f in bm.faces:
                if f.material_index == brilho:
                    for loop in f.loops:
                        loop[uv].uv = (0.002, 0.002)
            bmesh.update_edit_mesh(o.data)
    finally:
        bpy.ops.object.mode_set(mode='OBJECT')
        ts.use_uv_select_sync = sync
        ts.mesh_select_mode = modo
    return mede_uv(objs, brilho)


def mede_uv(objs, brilho=BRILHO, lado=2048):
    """Ocupação do atlas, densidade de texels (px por unidade) e faces fora de 0..1."""
    area_uv = area_3d = 0.0
    fora = 0
    por_obj = {}
    for o in objs:
        bm = bmesh.new()
        bm.from_mesh(o.data)
        uv = bm.loops.layers.uv.active
        a_uv = a_3d = 0.0
        for f in bm.faces:
            if f.material_index == brilho:
                continue
            ps = [loop[uv].uv for loop in f.loops]
            a = abs(sum(ps[i].x * ps[(i + 1) % len(ps)].y - ps[(i + 1) % len(ps)].x * ps[i].y for i in range(len(ps)))) / 2
            a_uv += a
            a_3d += f.calc_area()
            if any(p.x < -1e-4 or p.x > 1.0001 or p.y < -1e-4 or p.y > 1.0001 for p in ps):
                fora += 1
        bm.free()
        por_obj[o.name] = round(math.sqrt(a_uv / max(a_3d, 1e-9)) * lado)
        area_uv += a_uv
        area_3d += a_3d
    return dict(ocupacao=round(area_uv, 3), px_por_unidade=round(math.sqrt(area_uv / max(area_3d, 1e-9)) * lado),
                area_3d=round(area_3d, 2), fora=fora, por_objeto=por_obj)
