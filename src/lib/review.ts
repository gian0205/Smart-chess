import { Chess } from 'chess.js';
import type { PieceSymbol } from 'chess.js';
import type { AnalysisResult, Engine, Score } from './engine';
import { scoreToCp, winChance } from './analysis';
import { OPENINGS } from './openings';

export type Classification =
  | 'brilhante'
  | 'excelente'
  | 'traicoeiro'
  | 'livro'
  | 'melhor'
  | 'otimo'
  | 'bom'
  | 'imprecisao'
  | 'erro'
  | 'perdido'
  | 'capivarada';

/** Ordem de exibição na tabela-resumo. */
export const CLASS_ORDER: Classification[] = [
  'brilhante', 'excelente', 'traicoeiro', 'livro', 'melhor', 'otimo', 'bom', 'imprecisao', 'erro', 'perdido', 'capivarada',
];

export type ClassInfo = {
  label: string;
  /** Símbolo em texto: selo sobre o tabuleiro e texto alternativo do ícone. */
  symbol: string;
  color: string;
  /** O que a classificação quer dizer (legenda e dicas da tabela-resumo). */
  definition: string;
};

/**
 * Definições baseadas nas categorias usuais de revisão de partidas (modelo de pontos esperados:
 * quanto cai a chance de vitória de quem jogou). Os limites numéricos estão em `classify`.
 */
export const CLASS_INFO: Record<Classification, ClassInfo> = {
  brilhante: {
    label: 'Brilhante', symbol: '!!', color: '#26c2a3',
    definition: 'O melhor lance (ou quase) e ainda um sacrifício de peça que funciona, numa posição que não estava já ganha.',
  },
  excelente: {
    label: 'Excelente', symbol: '!', color: '#749bbf',
    definition: 'O único lance bom da posição: qualquer alternativa pioraria muito a situação de quem joga.',
  },
  traicoeiro: {
    label: 'Traiçoeiro', symbol: '!?', color: '#8d6bd8',
    definition: 'Não é o melhor lance, mas é bom e difícil de responder: deixa o adversário com uma única resposta que não perde muito.',
  },
  livro: {
    label: 'Livro', symbol: '▤', color: '#d5a47d',
    definition: 'Lance de teoria: a posição está na biblioteca de aberturas.',
  },
  melhor: {
    label: 'Melhor', symbol: '★', color: '#81b64c',
    definition: 'O lance que o motor escolheria (ou praticamente igual a ele).',
  },
  otimo: {
    label: 'Ótimo', symbol: '▲', color: '#77b34c',
    definition: 'Quase tão bom quanto o melhor: a chance de vitória cai menos de 2 pontos percentuais.',
  },
  bom: {
    label: 'Bom', symbol: '✓', color: '#95b776',
    definition: 'Não é o melhor nem ótimo, mas não estraga a posição (a chance de vitória cai de 2 a 5 pontos).',
  },
  imprecisao: {
    label: 'Imprecisão', symbol: '?!', color: '#f7c631',
    definition: 'Piora um pouco a posição (a chance de vitória cai de 5 a 10 pontos percentuais).',
  },
  erro: {
    label: 'Erro', symbol: '?', color: '#ffa459',
    definition: 'Piora a posição de forma clara e imediata (a chance de vitória cai de 10 a 20 pontos).',
  },
  perdido: {
    label: 'Chance perdida', symbol: '✗', color: '#ff7769',
    definition: 'O adversário tinha acabado de errar e o lance deixou passar a chance de punir esse erro.',
  },
  capivarada: {
    label: 'Capivarada', symbol: '??', color: '#fa412d',
    definition: 'Lance muito ruim, que entrega material ou a partida (a chance de vitória cai 20 pontos ou mais).',
  },
};

/** Chance de vitória das brancas em % (0–100). */
export function winPct(s: Score): number {
  return 50 + 50 * winChance(scoreToCp(s));
}

/**
 * Precisão de um lance (fórmula pública do Lichess, AccuracyPercent). Entradas em % do ponto de vista de quem jogou.
 * O "+ 1" faz parte da fórmula do Lichess: é o bônus de incerteza pela análise imperfeita.
 */
export function moveAccuracy(before: number, after: number): number {
  const diff = Math.max(0, before - after);
  const raw = 103.1668100711649 * Math.exp(-0.04354415386753951 * diff) - 3.166924740191411 + 1;
  return Math.max(0, Math.min(100, raw));
}

function stdDev(xs: number[]): number {
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, x) => a + (x - mean) ** 2, 0) / xs.length);
}

/**
 * Precisão da partida para cada lado, no método do Lichess (AccuracyPercent.gameAccuracy):
 * média das precisões ponderada pela volatilidade (desvio-padrão da % de vitória numa janela),
 * somada à média harmônica, dividido por 2. Erros em posições tensas pesam mais e um erro grave
 * não some na média.
 * winPcts: % de vitória das brancas em cada posição (a primeira é a inicial).
 * skip: índices de lance (0 = primeiro lance) que ficam de fora.
 */
export function gameAccuracies(
  winPcts: number[],
  whiteFirst: boolean,
  skip: Set<number> = new Set(),
): { white: number | null; black: number | null } {
  const moves = winPcts.length - 1;
  const size = Math.max(2, Math.min(8, Math.floor(moves / 10)));
  const windows: number[][] = [];
  for (let i = 0; i < size - 2; i++) windows.push(winPcts.slice(0, size));
  for (let i = 0; i + size <= winPcts.length; i++) windows.push(winPcts.slice(i, i + size));
  const side = { white: [] as { acc: number; w: number }[], black: [] as { acc: number; w: number }[] };
  for (let i = 0; i < moves; i++) {
    if (skip.has(i)) continue;
    const white = (i % 2 === 0) === whiteFirst;
    const before = white ? winPcts[i] : 100 - winPcts[i];
    const after = white ? winPcts[i + 1] : 100 - winPcts[i + 1];
    const w = Math.max(0.5, Math.min(12, stdDev(windows[i] ?? winPcts.slice(i, i + 2))));
    side[white ? 'white' : 'black'].push({ acc: moveAccuracy(before, after), w });
  }
  const total = (list: { acc: number; w: number }[]) => {
    if (list.length === 0) return null;
    const weighted = list.reduce((a, x) => a + x.acc * x.w, 0) / list.reduce((a, x) => a + x.w, 0);
    const harmonic = list.length / list.reduce((a, x) => a + 1 / Math.max(1, x.acc), 0);
    return Math.round(((weighted + harmonic) / 2) * 10) / 10;
  };
  return { white: total(side.white), black: total(side.black) };
}

const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

/** O lance deixa uma peça (não peão) onde o adversário ganha material com ela? */
export function isSacrifice(fen: string, uci: string): boolean {
  let c: Chess;
  let m;
  try {
    c = new Chess(fen);
    m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  } catch {
    return false;
  }
  if ((m.piece === 'p' && !m.promotion) || m.piece === 'k') return false;
  const value = VALUE[m.promotion ?? m.piece];
  const captured = m.captured ? VALUE[m.captured] : 0;
  if (value - captured < 2) return false;
  // Só lances legais contam: uma peça cravada não ataca nem defende.
  const to = m.to;
  const takes = c.moves({ verbose: true }).filter((x) => x.to === to);
  if (takes.length === 0) return false;
  let cheapest = Infinity;
  for (const t of takes) {
    c.move(t);
    const recapture = c.moves({ verbose: true }).some((x) => x.to === to);
    c.undo();
    if (!recapture) return true; // pendurada: o adversário ganha a peça de graça
    cheapest = Math.min(cheapest, VALUE[t.piece] || 99);
  }
  return cheapest < value;
}

const key = (fen: string) => fen.split(' ').slice(0, 4).join(' ');
let bookSet: Set<string> | null = null;
function book(): Set<string> {
  if (bookSet) return bookSet;
  bookSet = new Set();
  for (const o of OPENINGS) {
    const c = new Chess();
    for (const m of o.moves) {
      c.move(m);
      bookSet.add(key(c.fen()));
    }
  }
  return bookSet;
}

const STANDARD = key(new Chess().fen());

/** Quantos lances iniciais da partida estão na biblioteca de aberturas. */
export function bookPlies(startFen: string, sanMoves: string[]): number {
  if (key(startFen) !== STANDARD) return 0;
  const c = new Chess();
  let n = 0;
  for (const m of sanMoves) {
    try {
      c.move(m);
    } catch {
      break;
    }
    if (!book().has(key(c.fen()))) break;
    n++;
  }
  return n;
}

/** Valores de vitória em 0..1 do ponto de vista de quem jogou. */
export type ClassifyInput = {
  loss: number;
  isBest: boolean;
  secondLoss: number | null;
  sacrifice: boolean;
  book: boolean;
  winBefore: number;
  winAfter: number;
  opponentErred: boolean;
  recapture: boolean;
  /**
   * Quanto a segunda melhor resposta do adversário é pior para ele que a melhor (0..1).
   * null sem segunda resposta ou quando o lance foi captura (a retomada é forçada, não é armadilha).
   */
  trapGap?: number | null;
};

export function classify(i: ClassifyInput): Classification {
  if (i.book) return 'livro';
  const nearBest = i.isBest || i.loss < 0.005;
  if (nearBest) {
    if (i.sacrifice && i.winBefore < 0.97 && i.winAfter >= 0.5) return 'brilhante';
    if (i.isBest && !i.recapture && i.secondLoss !== null && i.secondLoss >= 0.1) return 'excelente';
    return 'melhor';
  }
  if (i.loss < 0.05 && i.trapGap != null && i.trapGap >= 0.15 && i.winAfter >= 0.3) return 'traicoeiro';
  if (i.loss < 0.02) return 'otimo';
  if (i.loss < 0.05) return 'bom';
  if (i.loss < 0.1) return 'imprecisao';
  if (i.opponentErred && i.winAfter >= 0.4) return 'perdido';
  if (i.loss < 0.2) return 'erro';
  return 'capivarada';
}

export function commentFor(c: Classification, san: string, bestSan: string | null): string {
  const best = bestSan ? ` O melhor era ${bestSan}.` : '';
  switch (c) {
    case 'brilhante':
      return `${san} é um lance brilhante! Um sacrifício que funciona.`;
    case 'excelente':
      return `${san} é excelente: era o único lance bom nesta posição.`;
    case 'traicoeiro':
      return `${san} é traiçoeiro: não é o melhor, mas o adversário só tem uma resposta que segura a posição.${best}`;
    case 'melhor':
      return `${san} é o melhor lance.`;
    case 'otimo':
      return `${san} é ótimo, quase tão bom quanto o melhor.${best}`;
    case 'bom':
      return `${san} é um bom lance.${best}`;
    case 'livro':
      return `${san} é um lance de teoria (está na biblioteca de aberturas).`;
    case 'imprecisao':
      return `${san} é uma imprecisão.${best}`;
    case 'erro':
      return `${san} é um erro.${best}`;
    case 'perdido':
      return `${san} deixou passar a chance de punir o erro do adversário.${best}`;
    case 'capivarada':
      return `${san} é uma capivarada!${best}`;
  }
}

export type ReviewedMove = {
  ply: number;
  san: string;
  uci: string;
  from: string;
  to: string;
  mover: 'white' | 'black';
  fenBefore: string;
  fenAfter: string;
  classification: Classification;
  /** O lance entrega material (ver isSacrifice). */
  sacrifice: boolean;
  accuracy: number;
  bestUci: string;
  bestSan: string | null;
  bestLineSan: string[];
  comment: string;
};

export type GameReview = {
  positions: AnalysisResult[];
  moves: ReviewedMove[];
  accuracy: { white: number | null; black: number | null };
  counts: { white: Record<Classification, number>; black: Record<Classification, number> };
};

function pvSan(fen: string, pv: string[], max = 8): string[] {
  const out: string[] = [];
  try {
    const c = new Chess(fen);
    for (const u of pv.slice(0, max)) out.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san);
  } catch {
    /* linha inválida: corta aqui */
  }
  return out;
}

function emptyCounts(): Record<Classification, number> {
  return Object.fromEntries(CLASS_ORDER.map((c) => [c, 0])) as Record<Classification, number>;
}

/** Monta a revisão lance a lance: cada lance é calculado uma vez, quando chega a posição seguinte. */
export class ReviewBuilder {
  private c: Chess;
  private bookN: number;
  private positions: AnalysisResult[] = [];
  private moves: ReviewedMove[] = [];
  private whiteFirst: boolean;
  private counts = { white: emptyCounts(), black: emptyCounts() };
  private prevTo: string | null = null;
  private prevClass: Classification | null = null;

  constructor(
    startFen: string,
    private sanMoves: string[],
  ) {
    this.c = new Chess(startFen);
    this.whiteFirst = this.c.turn() === 'w';
    this.bookN = bookPlies(startFen, sanMoves);
  }

  add(position: AnalysisResult): GameReview {
    this.positions.push(position);
    const i = this.positions.length - 2;
    if (i >= 0 && i < this.sanMoves.length) this.step(i);
    return this.snapshot();
  }

  snapshot(): GameReview {
    return {
      positions: this.positions.slice(),
      moves: this.moves.slice(),
      accuracy: gameAccuracies(
        this.positions.slice(0, this.moves.length + 1).map((p) => winPct(p.score)),
        this.whiteFirst,
      ),
      counts: { white: { ...this.counts.white }, black: { ...this.counts.black } },
    };
  }

  private step(i: number) {
    const c = this.c;
    const fenBefore = c.fen();
    const mover: 'white' | 'black' = c.turn() === 'w' ? 'white' : 'black';
    const m = c.move(this.sanMoves[i]);
    const uci = m.from + m.to + (m.promotion ?? '');
    const before = this.positions[i];
    const after = this.positions[i + 1];
    const sign = mover === 'white' ? 1 : -1;
    const mine = (sc: Score) => (sign === 1 ? winPct(sc) : 100 - winPct(sc));
    const wb = mine(before.score);
    const wa = mine(after.score);
    const second = before.lines?.[1];
    const secondLoss = second ? Math.max(0, wb - mine(second.score)) / 100 : null;
    const sacrifice = isSacrifice(fenBefore, uci);
    // Segunda melhor resposta do adversário: se ela é bem pior que a primeira, o lance é uma armadilha.
    const reply2 = after.lines?.[1];
    const trapGap = reply2 && !m.captured ? Math.max(0, mine(reply2.score) - wa) / 100 : null;
    const classification = classify({
      loss: Math.max(0, wb - wa) / 100,
      isBest: uci === before.bestMove,
      secondLoss,
      sacrifice,
      book: i < this.bookN,
      winBefore: wb / 100,
      winAfter: wa / 100,
      opponentErred: this.prevClass === 'erro' || this.prevClass === 'capivarada',
      recapture: Boolean(m.captured) && this.prevTo === m.to,
      trapGap,
    });
    const accuracy = moveAccuracy(wb, wa);
    const bestLineSan = pvSan(fenBefore, before.pv);
    const bestSan = bestLineSan[0] ?? null;
    const showBest = bestSan && bestSan !== m.san ? bestSan : null;
    this.counts[mover][classification]++;
    this.moves.push({
      ply: i + 1,
      san: m.san,
      uci,
      from: m.from,
      to: m.to,
      mover,
      fenBefore,
      fenAfter: c.fen(),
      classification,
      sacrifice,
      accuracy,
      bestUci: before.bestMove,
      bestSan,
      bestLineSan,
      comment: commentFor(classification, m.san, showBest),
    });
    this.prevTo = m.to;
    this.prevClass = classification;
  }
}

export function buildReview(startFen: string, sanMoves: string[], positions: AnalysisResult[]): GameReview {
  const b = new ReviewBuilder(startFen, sanMoves);
  let r = b.snapshot();
  for (const p of positions) r = b.add(p);
  return r;
}

/** Analisa todas as posições (MultiPV 2) e monta a revisão. */
export async function reviewGame(
  engine: Engine,
  sanMoves: string[],
  depth: number,
  onProgress: (done: number, total: number, partial: GameReview) => void,
  startFen?: string,
  signal?: AbortSignal,
): Promise<GameReview> {
  const start = startFen ?? new Chess().fen();
  const c = new Chess(start);
  const fens = [c.fen()];
  for (const m of sanMoves) {
    c.move(m);
    fens.push(c.fen());
  }
  const builder = new ReviewBuilder(start, sanMoves);
  let review = builder.snapshot();
  for (let i = 0; i < fens.length; i++) {
    if (signal?.aborted) throw new DOMException('Análise cancelada.', 'AbortError');
    review = builder.add(await engine.analyze(fens[i], depth, 2, signal));
    if (signal?.aborted) throw new DOMException('Análise cancelada.', 'AbortError');
    onProgress(i + 1, fens.length, review);
  }
  return review;
}
