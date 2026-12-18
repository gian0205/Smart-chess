# -*- coding: utf-8 -*-
"""As seis peças do xadrez de vidro. Cada função desenha uma peça num bmesh.

Linguagem do conjunto: sapata lapidada em doze facetas, corpo torneado liso e maciço, e anéis,
contas e remates no segundo acabamento (detalhe). No site, as brancas são de vidro jateado com
os detalhes polidos, e as pretas de vidro fumê polido com os detalhes foscos.

Toda casca é fechada, também por baixo: o vidro precisa do volume inteiro para a espessura
ser medida (ela vira a textura que escurece o vidro onde ele é mais grosso).
"""
import math

from mathutils import Vector

import xadrez_kit as K
import xadrez_pecas as DF
from xadrez_kit import TAU

CORPO, DETALHE = 0, 1
Z = Vector((0, 0, 1))
NOMES = {
    'Peao': 'SM_Vidro_Peao',
    'Torre': 'SM_Vidro_Torre',
    'Cavalo': 'SM_Vidro_Cavalo',
    'Bispo': 'SM_Vidro_Bispo',
    'Dama': 'SM_Vidro_Dama',
    'Rei': 'SM_Vidro_Rei',
}
LADOS = 40
FACETAS = 12
SAPATA = 0.08       # altura da sapata lapidada
NASCE = 0.074       # o corpo torneado nasce um pouco abaixo do topo da sapata
QUINA = 0.007       # chanfro dos cantos vivos do perfil


def sapata(bm, R):
    """Sapata lapidada: doze facetas planas, com a quina de cima cortada. Casca fechada."""
    c = 0.026
    pts = [(0.0, 0.0, CORPO), (R, 0.0, CORPO), (R, SAPATA - c, CORPO), (R - c, SAPATA, CORPO), (0.0, SAPATA, CORPO)]
    K.torno(bm, pts, lados=FACETAS, fase=TAU / FACETAS / 2, vivo=True)


def pe(R):
    """Começo do corpo torneado: degrau sobre a sapata e uma conta de detalhe. Termina em (R - 0.066, 0.172)."""
    r = R - 0.042
    P = K.Perfil(0.0, NASCE)
    P.ate(r, NASCE, False)
    P.ate(r, NASCE + 0.034)
    P.usa(DETALHE).ate(r - 0.012, NASCE + 0.046, False).conta(0.015, 0.04, n=4).usa(CORPO)
    P.ate(r - 0.024, NASCE + 0.098, False)
    return P


def perola(P, cz, r, n=7):
    """Remate em esfera no alto do perfil: nasce no raio em que o perfil está e fecha no polo."""
    r0 = min(P.fim[0], r * 0.98)
    a0 = -math.degrees(math.acos(r0 / r))
    P.ate(r0, cz + r * math.sin(math.radians(a0)), False)
    P.arco(cz, r, a0, 90, n=n, vivo=False)
    return P


# ---------------------------------------------------------------- peão


def peao(bm):
    R = 0.275
    sapata(bm, R)
    P = pe(R)
    P.bez((0.108, 0.22), (0.084, 0.475), n=6, vivo=False)
    P.usa(DETALHE).ate(0.150, 0.492).ate(0.158, 0.517).ate(0.114, 0.543, False).usa(CORPO)
    P.ate(0.088, 0.556, False)
    perola(P, 0.694, 0.156, n=10)
    K.torno(bm, P.pontos(QUINA), lados=36)


# ---------------------------------------------------------------- torre


def torre(bm):
    R = 0.33
    sapata(bm, R)
    P = pe(R)
    P.bez((0.222, 0.20), (0.214, 0.30), n=4, vivo=False)
    P.ate(0.194, 0.655, False)
    P.usa(DETALHE).conta(0.026, 0.05, n=4).usa(CORPO)
    P.bez((0.196, 0.775), (0.262, 0.80), n=5, vivo=False)
    P.usa(DETALHE).ate(0.280, 0.806).ate(0.280, 0.846).usa(CORPO)
    P.ate(0.270, 0.854, False)
    P.ate(0.270, 0.868)
    P.ate(0.186, 0.868)
    P.ate(0.186, 0.835, False)
    P.ate(0.0, 0.835)
    K.torno(bm, P.pontos(QUINA), lados=LADOS)
    # Ameias: seis blocos em arco, um pouco enterrados na borda.
    for k in range(6):
        m = K.pose((0, 0, 0.858), Z, K.gira((1, 0, 0), TAU * k / 6))
        K.prisma(bm, DF._setor(0.190, 0.268, math.radians(19), n=4), 0.128, m, CORPO, chanfro=0.012, afina=0.9, centro=(0.232, 0))


# ---------------------------------------------------------------- bispo


def bispo(bm):
    R = 0.31
    sapata(bm, R)
    P = pe(R)
    P.bez((0.118, 0.22), (0.086, 0.50), n=6, vivo=False)
    P.ate(0.072, 0.668, False)
    P.usa(DETALHE).ate(0.142, 0.684).ate(0.150, 0.709).ate(0.106, 0.735, False).usa(CORPO)
    P.ate(0.082, 0.748, False)
    P.usa(DETALHE).conta(0.03, 0.044, n=4).usa(CORPO)
    P.ate(0.086, 0.806, False)
    # Mitra em ogiva.
    P.bez3((0.205, 0.845), (0.190, 1.01), (0.046, 1.196), n=10, vivo=False)
    P.usa(DETALHE)
    perola(P, 1.252, 0.054, n=6)
    K.torno(bm, P.pontos(QUINA), lados=LADOS)
    # O corte da mitra: um friso inclinado no acabamento de detalhe.
    K.fatia(bm, P.raio_em, 0.985, 38, espessura=0.026, folga=0.004, n=28, mat=DETALHE)


# ---------------------------------------------------------------- dama


def dama(bm):
    R = 0.345
    sapata(bm, R)
    P = pe(R)
    P.bez((0.138, 0.225), (0.106, 0.52), n=6, vivo=False)
    P.ate(0.086, 0.79, False)
    P.usa(DETALHE).ate(0.160, 0.806).ate(0.168, 0.833).ate(0.120, 0.861, False).usa(CORPO)
    P.ate(0.094, 0.874, False)
    # Cálice que abre para a coroa.
    P.bez((0.098, 1.05), (0.202, 1.15), n=6, vivo=False)
    P.usa(DETALHE).ate(0.216, 1.156).ate(0.216, 1.188).usa(CORPO)
    P.ate(0.198, 1.194, False)
    P.bez3((0.172, 1.27), (0.10, 1.305), (0.05, 1.31), n=5, vivo=False)
    P.usa(DETALHE)
    perola(P, 1.378, 0.07, n=7)
    K.torno(bm, P.pontos(QUINA), lados=LADOS)
    # Coroa de oito pérolas.
    for k in range(8):
        K.bola(bm, K.gira((0.196, 0, 1.206), TAU * (k + 0.5) / 8), 0.046, DETALHE, lados=10, aneis=6)


# ---------------------------------------------------------------- rei


def rei(bm):
    R = 0.36
    sapata(bm, R)
    P = pe(R)
    P.bez((0.152, 0.225), (0.122, 0.54), n=6, vivo=False)
    P.ate(0.102, 0.866, False)
    P.usa(DETALHE).ate(0.174, 0.882).ate(0.182, 0.910).ate(0.132, 0.938, False).usa(CORPO)
    P.ate(0.106, 0.951, False)
    P.usa(DETALHE).conta(0.03, 0.044, n=4).usa(CORPO)
    P.ate(0.110, 1.008, False)
    P.bez((0.114, 1.158), (0.207, 1.243), n=6, vivo=False)
    P.usa(DETALHE).ate(0.224, 1.249).ate(0.224, 1.30).usa(CORPO)
    P.ate(0.202, 1.306, False)
    P.bez3((0.192, 1.388), (0.10, 1.428), (0.056, 1.433), n=5, vivo=False)
    P.ate(0.056, 1.452).ate(0.0, 1.452)
    K.torno(bm, P.pontos(QUINA), lados=LADOS)
    # Cruz, de frente para quem joga.
    cruz = [(-0.034, 0.0), (0.034, 0.0), (0.026, 0.094), (0.09, 0.084), (0.09, 0.15), (0.026, 0.14),
            (0.034, 0.244), (-0.034, 0.244), (-0.026, 0.14), (-0.09, 0.15), (-0.09, 0.084), (-0.026, 0.094)]
    m = K.pose((0, 0.024, 1.44), (0, -1, 0), (1, 0, 0))
    K.prisma(bm, cruz, 0.048, m, DETALHE, chanfro=0.009, duplo=True)


# ---------------------------------------------------------------- cavalo


def cavalo(bm):
    R = 0.34
    sapata(bm, R)
    P = pe(R)
    P.bez((0.262, 0.19), (0.262, 0.255), n=3)
    P.ate(0.262, 0.30).ate(0.0, 0.30)
    K.torno(bm, P.pontos(QUINA), lados=LADOS)

    # O pescoço e a cabeça são os do conjunto dark fantasy, lisos; nascem um pouco dentro do tambor.
    estacoes = [DF._escala(e) for e in DF.ESTACOES]
    primeira = dict(estacoes[0])
    primeira['d'] = (primeira['d'][0], 0.285)
    primeira['v'] = (primeira['v'][0], 0.285)
    estacoes[0] = primeira
    secs = K.secoes(estacoes, DF.PASSOS)
    ponta = DF._escala(dict(d=DF.PONTA, v=DF.PONTA, w=0))['d']
    s_em = lambda est: secs[min(int(round(est * DF.PASSOS)), len(secs) - 1)]
    eixo = lambda s: (Vector((s['d'][0], 0, s['d'][1])) - Vector((s['v'][0], 0, s['v'][1]))).normalized()
    dorso = lambda s: Vector((s['d'][0], 0, s['d'][1]))
    K.pele(bm, secs, voltas=24, mat=CORPO, ponta=ponta, tampa=True)
    K.anel(bm, 0.236, 0.024, 0.302, lados=LADOS, n=6, mat=DETALHE)

    # Crina: uma crista lisa e fina, do pé do pescoço à nuca.
    passos = [1.0 + 4.9 * i / 13 for i in range(14)]
    caminho, raios = [], []
    for i, est in enumerate(passos):
        s = s_em(est)
        t = i / (len(passos) - 1)
        alto = 0.075 * math.sin(math.pi * t) ** 0.6
        caminho.append(dorso(s) + eixo(s) * (alto * 0.35 - 0.012))
        raios.append(alto)
    raios[0] = raios[-1] = 0.0
    K.tubo(bm, caminho, raios, lados=8, mat=DETALHE, achat=0.34, cima=eixo(s_em(3.0)), tampa0=False, tampa1=False)

    for lado in (-1, 1):
        # Orelhas para trás e olhos.
        s = s_em(6.0)
        base = K.ponto_secao(s, lado * 0.62) - eixo(s) * 0.02
        K.espinho(bm, base, base + eixo(s) * 0.16 + Vector((-0.035, -lado * 0.012, 0.0)), 0.044, lados=6, mat=CORPO,
                  achat=0.6, cima=(1, 0, 0))
        p = K.ponto_secao(s_em(7.67), lado * 1.22)
        K.bola(bm, p, 0.027, DETALHE, escala=(1.2, 0.6, 0.9), lados=8, aneis=5)


DESENHOS = {'Peao': peao, 'Torre': torre, 'Cavalo': cavalo, 'Bispo': bispo, 'Dama': dama, 'Rei': rei}
ORDEM = ['Peao', 'Torre', 'Cavalo', 'Bispo', 'Dama', 'Rei']
