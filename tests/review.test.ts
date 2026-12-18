import { Chess } from 'chess.js';
import { describe, it, expect } from 'vitest';
import {
  winPct, moveAccuracy, gameAccuracies, isSacrifice, bookPlies, classify, commentFor, reviewGame, CLASS_INFO,
} from '../src/lib/review';
import type { ClassifyInput } from '../src/lib/review';
import type { Engine, AnalysisResult } from '../src/lib/engine';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const base: ClassifyInput = {
  loss: 0, isBest: false, secondLoss: null, sacrifice: false, book: false,
  winBefore: 0.5, winAfter: 0.5, opponentErred: false, recapture: false,
};

describe('win% and accuracy', () => {
  it('winPct is 50 at equality and from White view', () => {
    expect(winPct({ cp: 0 })).toBe(50);
    expect(winPct({ cp: 300 })).toBeGreaterThan(75);
    expect(winPct({ mate: -2 })).toBeLessThan(1);
  });
  it('moveAccuracy is ~100 with no loss and drops with loss', () => {
    expect(moveAccuracy(60, 60)).toBe(100);
    expect(moveAccuracy(60, 70)).toBe(100);
    expect(moveAccuracy(60, 40)).toBeCloseTo(41, 0);
    expect(moveAccuracy(100, 0)).toBe(0);
  });
});

describe('isSacrifice', () => {
  it('queen to a square attacked by a pawn is a sacrifice', () => {
    expect(isSacrifice('4k3/8/3p4/8/3Q4/8/8/4K3 w - - 0 1', 'd4e5')).toBe(true);
  });
  it('undefended knight left hanging is a sacrifice', () => {
    expect(isSacrifice('4k3/8/8/2r5/8/8/8/1N2K3 w - - 0 1', 'b1a3')).toBe(false);
    expect(isSacrifice('4k3/8/8/8/8/2r5/8/1N2K3 w - - 0 1', 'b1d2')).toBe(false);
    expect(isSacrifice('4k3/8/8/2r5/8/8/8/1N2K3 w - - 0 1', 'b1c3')).toBe(true);
  });
  it('equal trade is not a sacrifice', () => {
    expect(isSacrifice('4k3/8/8/3n4/8/8/1P6/3NK3 w - - 0 1', 'd1c3')).toBe(false);
  });
  it('pawn moves are never sacrifices', () => {
    expect(isSacrifice('4k3/8/8/3p4/8/8/4P3/4K3 w - - 0 1', 'e2e4')).toBe(false);
  });
});

describe('bookPlies', () => {
  it('counts leading moves found in the openings library', () => {
    expect(bookPlies(START, ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'h4'])).toBe(6);
  });
  it('custom start position has no book', () => {
    expect(bookPlies('4k3/8/8/8/8/8/8/4K3 w - - 0 1', ['Kd2'])).toBe(0);
  });
});

describe('classify', () => {
  it('book first', () => expect(classify({ ...base, book: true, loss: 0.3 })).toBe('livro'));
  it('best move', () => expect(classify({ ...base, isBest: true })).toBe('melhor'));
  it('only good move is great', () =>
    expect(classify({ ...base, isBest: true, secondLoss: 0.12 })).toBe('excelente'));
  it('recapture is never great', () =>
    expect(classify({ ...base, isBest: true, secondLoss: 0.4, recapture: true })).toBe('melhor'));
  it('sound sacrifice is brilliant', () =>
    expect(classify({ ...base, isBest: true, sacrifice: true, winBefore: 0.6, winAfter: 0.62 })).toBe('brilhante'));
  it('sacrifice when already totally winning is just best', () =>
    expect(classify({ ...base, isBest: true, sacrifice: true, winBefore: 0.98, winAfter: 0.98 })).toBe('melhor'));
  it('thresholds', () => {
    expect(classify({ ...base, loss: 0.004 })).toBe('melhor');
    expect(classify({ ...base, loss: 0.015 })).toBe('otimo');
    expect(classify({ ...base, loss: 0.04 })).toBe('bom');
    expect(classify({ ...base, loss: 0.07 })).toBe('imprecisao');
    expect(classify({ ...base, loss: 0.15 })).toBe('erro');
    expect(classify({ ...base, loss: 0.25 })).toBe('capivarada');
  });
  it('miss after opponent error', () => {
    expect(classify({ ...base, loss: 0.15, opponentErred: true, winAfter: 0.55 })).toBe('perdido');
    expect(classify({ ...base, loss: 0.3, opponentErred: true, winAfter: 0.2 })).toBe('capivarada');
  });
});

describe('classify: traiçoeiro', () => {
  it('good move that leaves the opponent a single reply is tricky', () =>
    expect(classify({ ...base, loss: 0.03, trapGap: 0.2 })).toBe('traicoeiro'));
  it('best move is never tricky', () =>
    expect(classify({ ...base, isBest: true, trapGap: 0.5 })).toBe('melhor'));
  it('needs a real gap and a small loss', () => {
    expect(classify({ ...base, loss: 0.03, trapGap: 0.1 })).toBe('bom');
    expect(classify({ ...base, loss: 0.07, trapGap: 0.4 })).toBe('imprecisao');
    expect(classify({ ...base, loss: 0.01, trapGap: null })).toBe('otimo');
  });
  it('every class has a definition', () => {
    for (const info of Object.values(CLASS_INFO)) expect(info.definition.length).toBeGreaterThan(10);
  });
});

describe('commentFor', () => {
  it('mentions the move and the best alternative', () => {
    expect(commentFor('capivarada', 'Nf6', 'Qxf7#')).toBe('Nf6 é uma capivarada! O melhor era Qxf7#.');
    expect(commentFor('melhor', 'e4', 'e4')).toBe('e4 é o melhor lance.');
  });
  it('every class has label, symbol and color', () => {
    for (const v of Object.values(CLASS_INFO)) {
      expect(v.label).toBeTruthy();
      expect(v.symbol).toBeTruthy();
      expect(v.color).toMatch(/^#/);
    }
  });
});

describe('reviewGame', () => {
  it('classifies the blunder in a scholar mate and computes accuracy', async () => {
    const sans = ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6', 'Qxf7#'];
    // Avaliações (perspectiva das brancas) de cada posição, da inicial até o mate.
    const evals: AnalysisResult[] = [
      { score: { cp: 30 }, pv: ['e2e4'], bestMove: 'e2e4', lines: [{ score: { cp: 30 }, pv: ['e2e4'] }, { score: { cp: 25 }, pv: ['d2d4'] }] },
      { score: { cp: 30 }, pv: ['e7e5'], bestMove: 'e7e5', lines: [{ score: { cp: 30 }, pv: ['e7e5'] }] },
      { score: { cp: 30 }, pv: ['g1f3'], bestMove: 'g1f3', lines: [{ score: { cp: 30 }, pv: ['g1f3'] }] },
      { score: { cp: 0 }, pv: ['b8c6'], bestMove: 'b8c6', lines: [{ score: { cp: 0 }, pv: ['b8c6'] }] },
      { score: { cp: 20 }, pv: ['f1c4'], bestMove: 'f1c4', lines: [{ score: { cp: 20 }, pv: ['f1c4'] }] },
      { score: { cp: 20 }, pv: ['g7g6'], bestMove: 'g7g6', lines: [{ score: { cp: 20 }, pv: ['g7g6'] }] },
      { score: { mate: 1 }, pv: ['h5f7'], bestMove: 'h5f7', lines: [{ score: { mate: 1 }, pv: ['h5f7'] }] },
      { score: { cp: 100000 }, pv: [], bestMove: '', lines: [{ score: { cp: 100000 }, pv: [] }] },
    ];
    let i = 0;
    const fake = { analyze: async () => evals[i++] } as unknown as Engine;
    const r = await reviewGame(fake, sans, 10, () => {});
    expect(r.moves).toHaveLength(7);
    expect(r.moves[0].classification).toBe('livro');
    expect(r.moves[5].san).toBe('Nf6');
    expect(r.moves[5].classification).toBe('capivarada');
    expect(r.moves[5].bestSan).toBe('g6');
    expect(r.moves[6].classification).toBe('melhor');
    expect(r.counts.black.capivarada).toBe(1);
    expect(r.accuracy.white).toBeGreaterThan(r.accuracy.black!);
    expect(Number.isNaN(r.accuracy.black)).toBe(false);
  });
});

describe('reviewGame incremental', () => {
  it('reuses already-built move entries across progress ticks', async () => {
    const sans = ['e4', 'e5', 'Nf3'];
    const r: AnalysisResult = { score: { cp: 20 }, pv: ['g1f3'], bestMove: 'g1f3', lines: [{ score: { cp: 20 }, pv: ['g1f3'] }] };
    const fake = { analyze: async () => r } as unknown as Engine;
    const ticks: import('../src/lib/review').GameReview[] = [];
    await reviewGame(fake, sans, 10, (_d, _t, p) => ticks.push(p));
    expect(ticks[ticks.length - 1].moves[0]).toBe(ticks[1].moves[0]);
    expect(ticks[1].positions).not.toBe(ticks[2].positions);
  });
});

describe('buildReview from custom FEN with mate scores', () => {
  it('black to move, no book, no NaN, correct movers', async () => {
    const { buildReview } = await import('../src/lib/review');
    const fen = '6k1/5ppp/8/8/8/8/5PPP/3R2K1 b - - 0 1';
    const sans = ['h6', 'Rd8#'];
    const mk = (score: import('../src/lib/engine').Score, best: string): AnalysisResult => ({ score, pv: best ? [best] : [], bestMove: best, lines: [{ score, pv: [best] }] });
    const r = buildReview(fen, sans, [mk({ mate: 1 }, 'g8f8'), mk({ mate: 1 }, 'd1d8'), mk({ cp: 100000 }, '')]);
    expect(r.moves.map((m) => m.mover)).toEqual(['black', 'white']);
    expect(r.moves.some((m) => m.classification === 'livro')).toBe(false);
    expect(r.moves[1].classification).toBe('melhor');
    for (const m of r.moves) expect(Number.isNaN(m.accuracy)).toBe(false);
    expect(Number.isNaN(r.accuracy.white!)).toBe(false);
    expect(Number.isNaN(r.accuracy.black!)).toBe(false);
  });
});

describe('isSacrifice: posições de referência', () => {
  const OPERA = ['e4', 'e5', 'Nf3', 'd6', 'd4', 'Bg4', 'dxe5', 'Bxf3', 'Qxf3', 'dxe5', 'Bc4', 'Nf6', 'Qb3', 'Qe7',
    'Nc3', 'c6', 'Bg5', 'b5', 'Nxb5', 'cxb5', 'Bxb5+', 'Nbd7', 'O-O-O', 'Rd8', 'Rxd7', 'Rxd7', 'Rd1', 'Qe6',
    'Bxd7+', 'Nxd7', 'Qb8+', 'Nxb8', 'Rd8#'];
  /** FEN antes do lance de índice i e o lance em UCI. */
  function at(i: number): [string, string] {
    const c = new Chess();
    for (const m of OPERA.slice(0, i)) c.move(m);
    const fen = c.fen();
    const m = c.move(OPERA[i]);
    return [fen, m.from + m.to + (m.promotion ?? '')];
  }
  const idx = (san: string) => OPERA.indexOf(san);

  it('Morphy (Ópera, 1858): sacrifícios reais', () => {
    expect(isSacrifice(...at(idx('Nxb5')))).toBe(true);
    expect(isSacrifice(...at(idx('Rxd7')))).toBe(true);
    expect(isSacrifice(...at(idx('Qb8+')))).toBe(true);
  });
  it('Morphy (Ópera, 1858): lances comuns não são sacrifício', () => {
    expect(isSacrifice(...at(idx('dxe5')))).toBe(false);
    expect(isSacrifice(...at(idx('Qxf3')))).toBe(false);
    expect(isSacrifice(...at(idx('Bc4')))).toBe(false);
    expect(isSacrifice(...at(idx('O-O-O')))).toBe(false);
  });
  it('promoção que entrega a dama nova é sacrifício', () => {
    expect(isSacrifice('1r5k/4P3/8/8/8/8/8/K7 w - - 0 1', 'e7e8q')).toBe(true);
    expect(isSacrifice('7k/4P3/8/8/8/8/8/K7 w - - 0 1', 'e7e8q')).toBe(false);
  });
});

describe('isSacrifice: peças cravadas', () => {
  it('a defender pinned to its king does not defend', () => {
    // Cavalo vai para c2; só a torre e2 "defende", mas ela está cravada pela torre e8.
    expect(isSacrifice('4r2k/8/8/8/b7/8/4R3/N3K3 w - - 0 1', 'a1c2')).toBe(true);
  });
  it('a pinned attacker cannot take the piece', () => {
    // Dama branca vai para d5; o único atacante (cavalo f6) está cravado contra o rei h8.
    expect(isSacrifice('7k/8/5n2/8/8/2B5/8/3QK3 w - - 0 1', 'd1d5')).toBe(false);
  });
});

describe('reviewGame com cancelamento (avaliação 2)', () => {
  it('passa o sinal ao motor e para quando cancelado', async () => {
    const ctrl = new AbortController();
    const seen: (AbortSignal | undefined)[] = [];
    const fake = {
      analyze: async (_fen: string, _d: number, _n?: number, signal?: AbortSignal) => {
        seen.push(signal);
        if (seen.length === 2) ctrl.abort();
        return { score: { cp: 0 }, bestMove: 'e2e4', pv: ['e2e4'], lines: [{ score: { cp: 0 }, pv: ['e2e4'] }] };
      },
    } as unknown as Engine;
    const p = reviewGame(fake, ['e4', 'e5', 'Nf3'], 10, () => {}, undefined, ctrl.signal);
    await expect(p).rejects.toMatchObject({ name: 'AbortError' });
    expect(seen).toHaveLength(2);
    expect(seen[0]).toBe(ctrl.signal);
  });
});

describe('precisão da partida no método do Lichess (avaliação 2)', () => {
  it('lance perfeito o tempo todo dá 100', () => {
    expect(gameAccuracies([50, 50, 50, 50], true)).toEqual({ white: 100, black: 100 });
  });

  it('média ponderada pela volatilidade + média harmônica', () => {
    // Brancas erram no 1º lance (50 → 30); depois nada muda. Janela 2: pesos 0,5 / 10 / 0,5.
    const a = moveAccuracy(50, 30);
    const weighted = (a * 10 + 100 * 0.5) / 10.5;
    const harmonic = 2 / (1 / a + 1 / 100);
    const r = gameAccuracies([50, 30, 30, 30], true);
    expect(r.white).toBeCloseTo((weighted + harmonic) / 2, 1);
    expect(r.black).toBe(100);
    // Bem abaixo da média simples, que esconderia o erro.
    expect(r.white!).toBeLessThan((a + 100) / 2 - 10);
  });

  it('pretas começando trocam quem jogou cada lance; lances pulados ficam de fora', () => {
    const r = gameAccuracies([50, 70, 70], false);
    expect(r.black).toBeLessThan(60);
    expect(r.white).toBe(100);
    expect(gameAccuracies([50, 70, 70], false, new Set([0])).black).toBeNull();
  });

  it('sem lances: null', () => {
    expect(gameAccuracies([50], true)).toEqual({ white: null, black: null });
  });
});
