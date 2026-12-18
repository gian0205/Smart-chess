# -*- coding: utf-8 -*-
"""Tabuleiro do xadrez de vidro.

Uma placa grossa de vidro com as bordas chanfradas, sobre uma base escura recuada com um
rodapé de aço, e quatro botões de aço que atravessam a placa nos cantos. O desenho das casas é
feito pelo site e fica debaixo da placa, na profundidade ESP: é visto através do vidro.
O topo da placa fica em z = 0, que é onde as peças pisam.
"""
import math

import xadrez_kit as K

MEIO = 1024 / 118 / 2       # meia-largura do desenho das casas (8 casas e a faixa das coordenadas)
ESP = 0.16                  # espessura da placa
SOBRA = 0.16                # quanto a placa passa do desenho das casas
RECUO = 0.18                # quanto a base fica para dentro do desenho
ALTURA_BASE = 0.62
PLACA, ARESTA, BASE, METAL = 0, 1, 2, 3


def _quadrado(meio, raio, n=6):
    """Contorno de um quadrado de cantos redondos, no sentido anti-horário."""
    pts = []
    for q, (sx, sy) in enumerate(((1, -1), (1, 1), (-1, 1), (-1, -1))):
        cx, cy = sx * (meio - raio), sy * (meio - raio)
        for i in range(n + 1):
            a = math.radians(-90 + 90 * q + 90 * i / n)
            pts.append((cx + raio * math.cos(a), cy + raio * math.sin(a)))
    return pts


def _casca(bm, niveis, mats, tampa_cima, tampa_baixo):
    """Casca fechada pelos contornos `niveis` [(pontos, z)], de baixo para cima; `mats[i]` é o material da faixa i."""
    aneis = [[bm.verts.new((x, y, z)) for x, y in pts] for pts, z in niveis]
    n = len(aneis[0])
    for i in range(len(aneis) - 1):
        A, B = aneis[i], aneis[i + 1]
        for k in range(n):
            k2 = (k + 1) % n
            bm.faces.new((A[k], A[k2], B[k2], B[k])).material_index = mats[i]
    bm.faces.new(aneis[-1]).material_index = tampa_cima
    bm.faces.new(list(reversed(aneis[0]))).material_index = tampa_baixo
    return aneis


def placa(bm):
    """A placa de vidro: topo e chanfro polidos, aresta esverdeada (o corte do vidro)."""
    m, r = MEIO + SOBRA, 0.16
    chanfro, quebra = 0.05, 0.012
    _casca(bm, [
        (_quadrado(m - quebra, r - quebra), -ESP),
        (_quadrado(m, r), -ESP + quebra),
        (_quadrado(m, r), -chanfro),
        (_quadrado(m - chanfro, r - chanfro), 0.0),
    ], [ARESTA, ARESTA, PLACA], PLACA, PLACA)


def base(bm):
    """A base escura, recuada debaixo da placa, com um rodapé de aço."""
    m, r = MEIO - RECUO, 0.10
    alto = -ESP - 0.006
    rodape = alto - ALTURA_BASE + 0.085
    fundo = alto - ALTURA_BASE
    salto = 0.016
    _casca(bm, [
        (_quadrado(m + salto - 0.012, r + salto - 0.012), fundo),
        (_quadrado(m + salto, r + salto), fundo + 0.012),
        (_quadrado(m + salto, r + salto), rodape - 0.008),
        (_quadrado(m + salto - 0.008, r + salto - 0.008), rodape),
        (_quadrado(m, r), rodape),
        (_quadrado(m, r), alto),
    ], [METAL, METAL, METAL, METAL, BASE], BASE, METAL)


def botao(bm, x, y):
    """Botão de aço: o pino atravessa a placa e a cabeça fica sobre o vidro."""
    P = K.Perfil(0.0, -ESP - 0.02, METAL)
    P.ate(0.062, -ESP - 0.02, False).ate(0.062, 0.0, False).ate(0.118, 0.0, False)
    P.ate(0.118, 0.034).ate(0.084, 0.046).ate(0.084, 0.04, False).ate(0.0, 0.04)
    K.move(K.torno(bm, P.pontos(0.005), lados=24), (x, y, 0.0))


def unidade(bm):
    placa(bm)
    base(bm)
    c = MEIO - 0.17
    for sx, sy in ((1, 1), (1, -1), (-1, 1), (-1, -1)):
        botao(bm, sx * c, sy * c)
