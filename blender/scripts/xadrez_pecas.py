# -*- coding: utf-8 -*-
"""As seis peças do xadrez dark fantasy. Cada função desenha uma peça num bmesh.

Linguagem do conjunto: pé com friso que brilha e tambor de runas, golas e coroas de ferro
(adorno), espinhos, e a alma da peça acesa (brilho).
"""
import math

from mathutils import Matrix, Vector

import xadrez_kit as K
from xadrez_kit import ADORNO, BRILHO, CORPO, TAU

Z = Vector((0, 0, 1))
NOMES = {
    'Peao': 'SM_Xadrez_Peao',
    'Torre': 'SM_Xadrez_Torre',
    'Cavalo': 'SM_Xadrez_Cavalo',
    'Bispo': 'SM_Xadrez_Bispo',
    'Dama': 'SM_Xadrez_Dama',
    'Rei': 'SM_Xadrez_Rei',
}


def pe(R):
    """Base comum: pé, friso que brilha, tambor das runas e anel de ferro. Termina em (R - 0.05, 0.19)."""
    P = K.Perfil(R, 0)  # sem fundo: a peça nunca é vista por baixo
    P.ate(R, 0.042, False)
    P.usa(BRILHO).ate(R - 0.02, 0.062, False).usa(CORPO)
    P.ate(R - 0.042, 0.062, False)
    P.ate(R - 0.042, 0.142, False)
    P.usa(ADORNO).ate(R - 0.03, 0.15, False).conta(0.016, 0.034, n=3).ate(R - 0.05, 0.19, False).usa(CORPO)
    return P


def runas_do_pe(bm, R, quantas, semente):
    K.runas_em_volta(bm, R - 0.042, 0.076, 0.052, quantas, semente, largura=0.034, traco=0.0095)


# ---------------------------------------------------------------- peão


def peao(bm):
    R = 0.29
    P = pe(R)
    P.bez((0.135, 0.215), (0.094, 0.47), n=4, vivo=False)
    P.usa(ADORNO).ate(0.165, 0.49).ate(0.172, 0.515).ate(0.118, 0.545, False).usa(CORPO)
    P.ate(0.088, 0.556, False)
    # Elmo: esfera com a viseira acesa em volta e um espigão em cima.
    cz, r = 0.675, 0.148
    P.arco(cz, r, -53.5, -6, n=4, vivo=False)
    P.ate(0.136, cz - 0.0125, False)
    P.usa(BRILHO).ate(0.136, cz + 0.0125, False).usa(CORPO)
    P.arco(cz, r, 6, 68, n=4, vivo=False)
    P.usa(ADORNO).ate(0.066, cz + 0.142, False).ate(0.066, cz + 0.158, False).ate(0.036, cz + 0.172, False)
    P.bez((0.022, cz + 0.215), (0.0, cz + 0.262), n=2, vivo=False)
    K.torno(bm, P.pontos(0.008), lados=24)
    runas_do_pe(bm, R, 6, 11)
    # Gola de espinhos.
    for k in range(6):
        a = TAU * (k + 0.5) / 6
        K.espinho(bm, K.gira((0.150, 0, 0.512), a), K.gira((0.232, 0, 0.585), a), 0.024, lados=4, mat=ADORNO,
                  achat=0.6, cima=K.gira((0, 1, 0), a))


# ---------------------------------------------------------------- torre


def _setor(r0, r1, meio_ang, n=3):
    """Contorno de um setor de anel (ameia) centrado no eixo X."""
    fora = [(r1 * math.cos(a), r1 * math.sin(a)) for a in (meio_ang * (2 * i / n - 1) for i in range(n + 1))]
    dentro = [(r0 * math.cos(a), r0 * math.sin(a)) for a in (meio_ang * (1 - 2 * i / n) for i in range(n + 1))]
    return fora + dentro


def torre(bm):
    R = 0.35
    P = pe(R)
    r0, z0, r1, z1 = 0.268, 0.215, 0.226, 0.70
    P.ate(r0, z0)
    fiadas = 5
    for i in range(1, fiadas):
        z = z0 + (z1 - z0) * i / fiadas
        r = r0 + (r1 - r0) * i / fiadas
        P.ate(r + 0.0006, z - 0.007, False).ate(r - 0.011, z, False).ate(r - 0.0006, z + 0.007, False)
    P.ate(r1, z1, False)
    P.bez((0.226, 0.785), (0.292, 0.80), n=4, vivo=False)
    P.usa(ADORNO).ate(0.306, 0.806).ate(0.306, 0.848).usa(CORPO)
    P.ate(0.296, 0.854, False)
    P.ate(0.296, 0.905)
    P.ate(0.226, 0.905)
    P.ate(0.226, 0.868, False)
    P.ate(0.150, 0.868, False)
    P.ate(0.150, 0.842, False)
    P.usa(BRILHO).ate(0.0, 0.842)
    K.torno(bm, P.pontos(0.008), lados=28)
    # Cristais saindo do fosso aceso.
    for (x, y, alt, raio) in ((0.02, 0.01, 0.15, 0.05), (-0.06, 0.05, 0.09, 0.034), (0.05, -0.07, 0.07, 0.03)):
        K.gema(bm, (x, y, 0.86), (x * 1.5, y * 1.5, 1.0), raio, alt, 0.04, lados=5)
    runas_do_pe(bm, R, 10, 23)
    parede = lambda z: r0 + (r1 - r0) * (z - z0) / (z1 - z0)
    # Ameias como presas, seteiras acesas e contrafortes.
    for k in range(6):
        m = Matrix.Rotation(TAU * k / 6, 4, 'Z') @ Matrix.Translation((0, 0, 0.905))
        K.prisma(bm, _setor(0.228, 0.298, math.radians(18)), 0.125, m, CORPO, chanfro=0.012, afina=0.84, centro=(0.27, 0))
    for k in range(4):
        a = TAU * (k + 0.5) / 4
        radial = K.gira((1, 0, 0), a)
        tang = K.gira((0, 1, 0), a)
        m = K.pose(tang * 0.012, -tang, radial)
        K.prisma(bm, [(0.19, 0.345), (parede(0.345) + 0.004, 0.345), (parede(0.60) + 0.004, 0.60), (0.19, 0.60)], 0.024, m, BRILHO)
        a = TAU * k / 4
        radial = K.gira((1, 0, 0), a)
        tang = K.gira((0, 1, 0), a)
        m = K.pose(tang * 0.03, -tang, radial)
        K.prisma(bm, [(0.2, 0.19), (0.318, 0.19), (0.318, 0.27), (parede(0.33) + 0.03, 0.33), (parede(0.60) + 0.03, 0.60),
                      (parede(0.70) + 0.004, 0.70), (0.2, 0.70)], 0.06, m, CORPO, chanfro=0.01, duplo=True)


# ---------------------------------------------------------------- bispo


def bispo(bm):
    R = 0.33
    P = pe(R)
    P.bez((0.15, 0.22), (0.10, 0.44), n=5, vivo=False)
    P.ate(0.082, 0.62, False)
    P.usa(ADORNO).ate(0.150, 0.635).ate(0.158, 0.66).ate(0.108, 0.688, False).usa(CORPO)
    P.ate(0.084, 0.70, False)
    P.usa(ADORNO).ate(0.124, 0.712).ate(0.124, 0.732).usa(CORPO)
    P.ate(0.092, 0.745, False)
    # Mitra em ogiva.
    P.bez3((0.208, 0.80), (0.186, 0.99), (0.046, 1.168), n=9, vivo=False)
    P.usa(ADORNO).ate(0.060, 1.176, False).conta(0.012, 0.03, n=3).ate(0.030, 1.214, False)
    P.bez((0.020, 1.262), (0.0, 1.325), n=2, vivo=False)
    K.torno(bm, P.pontos(0.008), lados=28)
    runas_do_pe(bm, R, 9, 37)
    # O corte da mitra, aceso.
    K.fatia(bm, P.raio_em, 0.955, 40, espessura=0.024, folga=0.005, n=24)
    for k in range(6):
        a = TAU * k / 6
        K.espinho(bm, K.gira((0.138, 0, 0.655), a), K.gira((0.214, 0, 0.725), a), 0.022, lados=4, mat=ADORNO,
                  achat=0.6, cima=K.gira((0, 1, 0), a))


# ---------------------------------------------------------------- dama


def dama(bm):
    R = 0.36
    P = pe(R)
    P.bez((0.17, 0.215), (0.125, 0.46), n=5, vivo=False)
    P.ate(0.098, 0.74, False)
    P.usa(ADORNO).ate(0.166, 0.755).ate(0.174, 0.782).ate(0.120, 0.812, False).usa(CORPO)
    P.ate(0.096, 0.826, False)
    P.bez((0.100, 1.02), (0.206, 1.12), n=6, vivo=False)
    P.usa(ADORNO).ate(0.222, 1.126).ate(0.222, 1.168).usa(CORPO)
    P.ate(0.198, 1.174, False)
    P.bez3((0.185, 1.27), (0.105, 1.30), (0.0, 1.305), n=5, vivo=False)
    K.torno(bm, P.pontos(0.008), lados=28)
    runas_do_pe(bm, R, 10, 41)
    # Coroa de espinhos em volta de um cristal.
    for k in range(8):
        a = TAU * k / 8
        radial = K.gira((1, 0, 0), a)
        K.espinho(bm, K.gira((0.196, 0, 1.15), a), K.gira((0.226, 0, 1.44), a), 0.036, lados=4, mat=ADORNO,
                  curva=radial * 0.075, achat=0.55, cima=K.gira((0, 1, 0), a), n=4)
    for k in range(8):
        a = TAU * (k + 0.5) / 8
        K.espinho(bm, K.gira((0.205, 0, 1.15), a), K.gira((0.262, 0, 1.255), a), 0.022, lados=4, mat=ADORNO,
                  achat=0.6, cima=K.gira((0, 1, 0), a))
    K.gema(bm, (0, 0, 1.375), Z, 0.078, 0.155, 0.10, lados=6)
    for k in range(4):
        a = TAU * (k + 0.5) / 4
        K.espinho(bm, K.gira((0.085, 0, 1.27), a), K.gira((0.058, 0, 1.43), a), 0.022, lados=4, mat=ADORNO,
                  curva=K.gira((0.045, 0, 0), a), achat=0.6, cima=K.gira((0, 1, 0), a), n=3)


# ---------------------------------------------------------------- rei


def rei(bm):
    R = 0.37
    P = pe(R)
    P.bez((0.19, 0.215), (0.145, 0.50), n=5, vivo=False)
    P.ate(0.118, 0.84, False)
    P.usa(ADORNO).ate(0.190, 0.855).ate(0.198, 0.885).ate(0.140, 0.915, False).usa(CORPO)
    P.ate(0.112, 0.93, False)
    P.usa(ADORNO).ate(0.150, 0.945).ate(0.150, 0.966).usa(CORPO)
    P.ate(0.116, 0.98, False)
    P.bez((0.116, 1.12), (0.214, 1.205), n=6, vivo=False)
    P.usa(ADORNO).ate(0.232, 1.211).ate(0.232, 1.272).usa(CORPO)
    P.ate(0.204, 1.278, False)
    P.bez3((0.20, 1.375), (0.105, 1.42), (0.052, 1.426), n=5, vivo=False)
    P.usa(ADORNO).ate(0.064, 1.432, False).conta(0.012, 0.03, n=3).ate(0.036, 1.468, False).ate(0.0, 1.468)
    K.torno(bm, P.pontos(0.008), lados=28)
    runas_do_pe(bm, R, 11, 53)
    # Coroa: seis placas em ponta, com uma pedra acesa entre elas.
    placa = [(-0.058, 0.0), (0.058, 0.0), (0.064, 0.085), (0.034, 0.118), (0.0, 0.178), (-0.034, 0.118), (-0.064, 0.085)]
    for k in range(6):
        a = TAU * k / 6
        radial = K.gira((1, 0, 0), a)
        tang = K.gira((0, 1, 0), a)
        fora = (radial + Z * 0.22).normalized()
        m = K.pose(radial * 0.214 + Z * 1.245, fora, tang)
        K.prisma(bm, placa, 0.026, m, ADORNO, chanfro=0.008)
        b = TAU * (k + 0.5) / 6
        K.bola(bm, K.gira((0.236, 0, 1.243), b), 0.024, BRILHO, lados=6, aneis=4)
    # Cruz de ferro com uma pedra no centro.
    cruz = [(-0.036, 0.0), (0.036, 0.0), (0.021, 0.098), (0.088, 0.084), (0.088, 0.156), (0.021, 0.142),
            (0.036, 0.25), (-0.036, 0.25), (-0.021, 0.142), (-0.088, 0.156), (-0.088, 0.084), (-0.021, 0.098)]
    m = K.pose((0, 0.021, 1.458), (0, -1, 0), (1, 0, 0))
    K.prisma(bm, cruz, 0.042, m, ADORNO, chanfro=0.008, duplo=True)
    K.gema(bm, (0, 0, 1.578), (0, 1, 0), 0.03, 0.04, 0.04, lados=4)


# ---------------------------------------------------------------- cavalo

# Perfil de lado (olhando para +X): d = linha de cima (crina, testa, chanfro),
# v = linha de baixo (peito, garganta, queixada). w = meia-largura.
ESTACOES = [
    dict(d=(-0.25, 0.30), v=(0.27, 0.30), w=0.235, td=0.25, tv=0.10, e=2.4),
    dict(d=(-0.275, 0.47), v=(0.30, 0.44), w=0.225, td=0.34, tv=0.10, e=2.4),
    dict(d=(-0.285, 0.63), v=(0.24, 0.565), w=0.198, td=0.42, tv=0.14, e=2.3),
    dict(d=(-0.255, 0.79), v=(0.165, 0.665), w=0.172, td=0.48, tv=0.18, e=2.2),
    dict(d=(-0.195, 0.93), v=(0.132, 0.735), w=0.156, td=0.48, tv=0.20, e=2.2),
    dict(d=(-0.10, 1.045), v=(0.142, 0.775), w=0.150, td=0.40, tv=0.22, e=2.2),
    dict(d=(0.03, 1.10), v=(0.165, 0.755), w=0.146, td=0.26, tv=0.30, e=2.3),
    dict(d=(0.16, 1.085), v=(0.215, 0.712), w=0.142, td=0.15, tv=0.40, e=2.4),
    dict(d=(0.275, 1.01), v=(0.285, 0.688), w=0.126, td=0.12, tv=0.44, e=2.4),
    dict(d=(0.37, 0.905), v=(0.345, 0.672), w=0.100, td=0.12, tv=0.40, e=2.5),
    dict(d=(0.445, 0.80), v=(0.405, 0.652), w=0.088, td=0.10, tv=0.28, e=2.6),
    dict(d=(0.50, 0.705), v=(0.452, 0.632), w=0.082, td=0.10, tv=0.18, e=2.6),
]
PONTA = (0.495, 0.652)
PASSOS = 3


def _escala(e, sx=0.9, sz=0.93, dx=-0.01):
    f = lambda p: (p[0] * sx + dx, 0.30 + (p[1] - 0.30) * sz)
    out = dict(e)
    out['d'], out['v'] = f(e['d']), f(e['v'])
    out['w'] = e['w'] * sx
    return out


def cavalo(bm):
    R = 0.35
    P = pe(R)
    P.bez((0.262, 0.20), (0.262, 0.262), n=3)
    P.ate(0.262, 0.30).ate(0.19, 0.30)  # o resto do tampo fica escondido debaixo do pescoço
    K.torno(bm, P.pontos(0.008), lados=32)
    runas_do_pe(bm, R, 10, 67)

    secs = K.secoes([_escala(e) for e in ESTACOES], PASSOS)
    ponta = _escala(dict(d=PONTA, v=PONTA, w=0))['d']
    s_em = lambda est: secs[min(int(round(est * PASSOS)), len(secs) - 1)]
    eixo = lambda s: (Vector((s['d'][0], 0, s['d'][1])) - Vector((s['v'][0], 0, s['v'][1]))).normalized()
    dorso = lambda s: Vector((s['d'][0], 0, s['d'][1]))
    K.pele(bm, secs, voltas=20, mat=CORPO, ponta=ponta, tampa=False)
    K.anel(bm, 0.236, 0.024, 0.302, lados=32, n=6, mat=ADORNO)

    # Crina de lâminas, do pé do pescoço à nuca.
    for i, est in enumerate((1.0, 1.67, 2.33, 3.0, 3.67, 4.33, 5.0, 5.67)):
        s, s2 = s_em(est), s_em(est + 0.34)
        ao_longo = (dorso(s2) - dorso(s)).normalized()
        e = eixo(s)
        alt = (0.135, 0.10)[i % 2] * (0.8 if i in (0, 7) else 1.0)
        base = dorso(s) - e * 0.035
        ponta_l = dorso(s) + e * alt - ao_longo * (0.05 + alt * 0.3)
        K.espinho(bm, base, ponta_l, 0.07, lados=4, mat=ADORNO, achat=0.26, cima=ao_longo)

    # Chanfro (armadura da cara) com crista e chifre.
    K.placa(bm, secs[int(6.4 * PASSOS):], 1.0, colunas=6, folga=0.014, fundo=0.008, mat=ADORNO, crista=0.012)
    s = s_em(7.0)
    frente = (dorso(s_em(8.0)) - dorso(s_em(6.0))).normalized()
    K.espinho(bm, dorso(s) - eixo(s) * 0.01, dorso(s) + eixo(s) * 0.17 + frente * 0.11, 0.034, lados=6, mat=ADORNO,
              curva=frente * -0.02, n=3)

    # Orelhas para trás, olhos e narinas acesos.
    for lado in (-1, 1):
        s = s_em(6.0)
        base = K.ponto_secao(s, lado * 0.62) - eixo(s) * 0.02
        K.espinho(bm, base, base + eixo(s) * 0.155 + Vector((-0.035, -lado * 0.012, 0.0)), 0.042, lados=5, mat=CORPO,
                  achat=0.6, cima=(1, 0, 0))
        s = s_em(7.67)
        p = K.ponto_secao(s, lado * 1.22)
        K.bola(bm, p, 0.028, BRILHO, escala=(1.25, 0.6, 0.85), lados=8, aneis=5)
        # Rodela de ferro na bochecha.
        p = K.ponto_secao(s_em(7.0), lado * 2.05)
        K.tubo(bm, [p + Vector((0, lado * 0.004, 0)), p + Vector((0, -lado * 0.014, 0)), p + Vector((0, -lado * 0.022, 0))],
               [0.05, 0.046, 0.0], lados=8, mat=ADORNO, cima=(1, 0, 0))
        s = s_em(11.0)
        p = K.ponto_secao(s, lado * 0.95) + Vector((0.008, 0, 0))
        K.bola(bm, p, 0.014, BRILHO, escala=(1.0, 0.7, 1.2), lados=6, aneis=4)

    # Arreio: focinheira e duas cintas no pescoço.
    K.cinta(bm, secs[int(9.67 * PASSOS):int(9.67 * PASSOS) + 2], voltas=14, folga=0.012, fundo=0.006, mat=ADORNO)
    K.cinta(bm, secs[int(2.67 * PASSOS):int(2.67 * PASSOS) + 2], voltas=16, folga=0.012, fundo=0.006, mat=ADORNO)


DESENHOS = {'Peao': peao, 'Torre': torre, 'Cavalo': cavalo, 'Bispo': bispo, 'Dama': dama, 'Rei': rei}
ORDEM = ['Peao', 'Torre', 'Cavalo', 'Bispo', 'Dama', 'Rei']
