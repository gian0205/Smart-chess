# -*- coding: utf-8 -*-
"""Moldura do tabuleiro dark fantasy.

Um lado (o de baixo, virado para -Y) mais o bloco do canto direito; a moldura inteira são
quatro cópias giradas de 90°, todas com a mesma textura. O tampo com as casas é desenhado
pelo site e encaixa por dentro: meia-largura 1024/118/2.
"""
import math

from mathutils import Vector

import xadrez_kit as K
from xadrez_kit import ADORNO, BRILHO, CORPO, TAU

MEIO = 1024 / 118 / 2
DENTRO = MEIO - 0.004       # borda de dentro da moldura (o tampo entra 4 mm por baixo dela)
PAREDE = 4.70               # face do friso (fundo dos nichos)
CANTO = 4.60                # centro do bloco de canto
RAIZ2 = math.sqrt(2.0)

# Perfil do lado, de dentro para fora: (distância do centro, altura, material do trecho).
PERFIL = [
    (DENTRO, -0.03, CORPO), (DENTRO, 0.045, CORPO), (4.36, 0.07, CORPO), (4.47, 0.07, CORPO),
    (4.478, 0.062, CORPO), (4.552, 0.062, ADORNO), (4.56, 0.07, CORPO),
    (4.70, 0.07, CORPO), (4.745, 0.048, CORPO), (4.79, 0.0, CORPO), (4.80, -0.045, CORPO),
    (4.775, -0.085, CORPO), (4.72, -0.11, CORPO), (PAREDE, -0.13, CORPO),
    (PAREDE, -0.52, CORPO), (4.76, -0.55, CORPO), (4.76, -0.585, CORPO), (4.86, -0.65, CORPO),
    (4.92, -0.65, CORPO), (4.92, -0.80, CORPO),
]


def _frente(x, z, r=PAREDE):
    """Matriz de um plano de pé na face do lado: X local = X, Y local = Z (para cima), Z local = para fora (-Y)."""
    return K.pose((x, -r, z), (0, -1, 0), (1, 0, 0))


def _nicho(meia_painel, altura, meia_vao, raio, folga=0.04, n=6):
    """Contorno de um painel (y de -altura a 0) com um vão em ogiva aberto até embaixo.

    Cada lado da ogiva é um arco de círculo de raio `raio` com centro do outro lado do eixo.
    """
    desvio = raio - meia_vao
    flecha = math.sqrt(raio * raio - desvio * desvio)
    pe = -folga - flecha
    arco = []
    for i in range(n + 1):
        ang = math.asin(flecha / raio) * i / n
        arco.append((desvio - raio * math.cos(ang), pe + raio * math.sin(ang)))
    direita = [(-x, y) for x, y in reversed(arco)][1:]
    return ([(-meia_painel, -altura), (-meia_vao, -altura)] + arco + direita +
            [(meia_vao, -altura), (meia_painel, -altura), (meia_painel, 0.0), (-meia_painel, 0.0)])


def lado(bm):
    """O lado de baixo do tabuleiro, de canto a canto."""
    K.faixa(bm, PERFIL, -4.45, 4.45, trechos=3)
    # Arcada: um nicho em ogiva por casa, com uma runa acesa no fundo, e pilastras nas divisas.
    painel = _nicho(0.5, 0.39, 0.25, 0.32)
    for i in range(9):
        x = -4.0 + i
        K.prisma(bm, [(-0.07, 0.0), (0.07, 0.0), (0.07, 0.39), (-0.07, 0.39)], 0.075, _frente(x, -0.52), CORPO,
                 chanfro=0.014, base=False)
        # Tachão de bronze no tampo, alinhado com a pilastra.
        K.tubo(bm, [(x, -4.63, 0.066), (x, -4.63, 0.082), (x, -4.63, 0.098)], [0.034, 0.028, 0.0], lados=6, mat=ADORNO,
               tampa0=False, tampa1=False, vivo=True)
    for i in range(8):
        x = -3.5 + i
        K.prisma(bm, painel, 0.045, _frente(x, -0.13), CORPO, chanfro=0.008, base=False)
        K.runa(bm, lambda u, v, h, x=x: Vector((x + u, -(PAREDE + h), -0.475 + v)), (i * 5 + 3) % len(K.RUNAS),
               0.15, 0.21, 0.027, salto=0.007, fundo=0.004, mat=BRILHO)
        # Pingente de bronze na ponta da ogiva.
        K.gema(bm, (x, -(PAREDE + 0.05), -0.172), (0, 0, -1), 0.02, 0.045, 0.025, lados=4, mat=ADORNO)


def canto(bm):
    """Bloco do canto direito: pedestal quadrado com colunetas, garras de bronze e um cristal aceso."""
    c = Vector((CANTO, -CANTO, 0.0))
    P = K.Perfil(0.42, -0.80)
    P.ate(0.42, -0.65).ate(0.32, -0.575, False).ate(0.32, -0.545).ate(0.24, -0.52, False)
    P.ate(0.24, -0.14, False).ate(0.26, -0.11, False).ate(0.295, -0.07, False).ate(0.30, -0.02, False)
    P.ate(0.30, 0.10).ate(0.275, 0.125, False).ate(0.215, 0.125, False).ate(0.20, 0.14, False)
    P.ate(0.20, 0.185).ate(0.18, 0.205, False).ate(0.0, 0.205)
    pts = [(r * RAIZ2, z, m) for r, z, m in P.pontos(0.012)]
    K.move(K.torno(bm, pts, lados=4, fase=math.pi / 4, vivo=True), c)
    # Colunetas nas três quinas que aparecem (a de dentro fica debaixo do tampo).
    for sx, sy in ((1, -1), (1, 1), (-1, -1)):
        col = K.Perfil(0.05, -0.52)
        col.ate(0.05, -0.50, False).ate(0.037, -0.485, False).ate(0.037, -0.175, False).ate(0.05, -0.16, False).ate(0.05, -0.135, False)
        K.move(K.torno(bm, col.pontos(0.0), lados=8), c + Vector((sx * 0.24, sy * 0.24, 0.0)))
    # Runa grande nas duas faces de fora.
    K.runa(bm, lambda u, v, h: Vector((c.x + u, c.y - 0.24 - h, -0.46 + v)), 13, 0.18, 0.27, 0.032, salto=0.007, fundo=0.004)
    K.runa(bm, lambda u, v, h: Vector((c.x + 0.24 + h, c.y + u, -0.46 + v)), 6, 0.18, 0.27, 0.032, salto=0.007, fundo=0.004)
    # Engaste de bronze, quatro garras e o cristal.
    m = K.Perfil(0.14, 0.198, ADORNO)
    m.ate(0.14, 0.222, False).conta(0.016, 0.034, n=3).ate(0.105, 0.272, False).ate(0.06, 0.258, False).ate(0.0, 0.258, False)
    K.move(K.torno(bm, m.pontos(0.0), lados=12), c)
    for k in range(4):
        a = TAU * (k + 0.5) / 4
        radial = K.gira((1, 0, 0), a)
        K.espinho(bm, c + K.gira((0.112, 0, 0.25), a), c + K.gira((0.055, 0, 0.56), a), 0.036, lados=4, mat=ADORNO,
                  curva=radial * 0.1, achat=0.55, cima=K.gira((0, 1, 0), a), n=4)
    K.gema(bm, c + Vector((0, 0, 0.43)), (0, 0, 1), 0.085, 0.24, 0.17, lados=6)


def unidade(bm):
    lado(bm)
    canto(bm)
