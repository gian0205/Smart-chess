// Contas do tabuleiro 3D que não dependem do Babylon.js (e por isso dá para testar no jsdom).
//
// Coordenadas da cena: cada casa mede 1, o centro do tabuleiro é a origem e o tampo fica em y = 0.
// As colunas a…h vão de x = -3,5 a 3,5 e as fileiras 1…8 de z = -3,5 a 3,5,
// então as brancas ficam do lado de z negativo.

export type PieceKind = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
/** Cor + tipo, ex.: 'wn' é cavalo branco. */
export type PieceCode = `${'w' | 'b'}${PieceKind}`;

const FILES = 'abcdefgh';

/** Peças da posição, por casa. Ignora o que não for a parte do tabuleiro do FEN. */
export function parseBoard(fen: string): Map<string, PieceCode> {
  const board = new Map<string, PieceCode>();
  const rows = (fen.split(' ')[0] ?? '').split('/');
  rows.slice(0, 8).forEach((row, i) => {
    const rank = 8 - i;
    let file = 0;
    for (const ch of row) {
      if (file > 7) break;
      if (ch >= '1' && ch <= '8') {
        file += Number(ch);
        continue;
      }
      const kind = ch.toLowerCase();
      if ('pnbrqk'.includes(kind)) {
        const color = ch === kind ? 'b' : 'w';
        board.set(`${FILES[file]}${rank}`, `${color}${kind as PieceKind}`);
      }
      file++;
    }
  });
  return board;
}

export function squareToXZ(square: string): { x: number; z: number } {
  const file = FILES.indexOf(square[0]);
  const rank = Number(square[1]);
  return { x: file - 3.5, z: rank - 4.5 };
}

/**
 * Giro em torno de y que deixa o cavalo olhando para a frente, isto é, para o lado do adversário:
 * as brancas olham para +z e as pretas para −z. `nose` diz para onde o focinho aponta no molde
 * sem giro: 1 se para +x, -1 se para −x. (No Babylon.js um giro positivo em y leva +z para +x.)
 */
export function knightYaw(color: 'w' | 'b', nose: 1 | -1): number {
  const ahead = color === 'w' ? 1 : -1;
  return (-nose * ahead * Math.PI) / 2;
}

/** Casa sob o ponto (x, z) do tampo, ou null fora do tabuleiro. */
export function xzToSquare(x: number, z: number): string | null {
  const file = Math.floor(x + 4);
  const rank = Math.floor(z + 4) + 1;
  if (file < 0 || file > 7 || rank < 1 || rank > 8) return null;
  return `${FILES[file]}${rank}`;
}

/**
 * Tabuleiro de vidro: as casas ficam debaixo da placa, e quem olha de lado as vê deslocadas,
 * como o fundo de uma piscina. `point` é onde o raio da vista entra no topo da placa e `dir` a
 * direção dele (descendo); devolve o ponto das casas, `thickness` abaixo, que aparece ali.
 */
export function throughGlass(
  point: { x: number; z: number },
  dir: { x: number; y: number; z: number },
  thickness: number,
  ior: number,
): { x: number; z: number } {
  const len = Math.hypot(dir.x, dir.y, dir.z) || 1;
  // Lei de Snell: ao entrar no vidro, a parte horizontal da direção encolhe pelo índice de refração.
  const hx = dir.x / len / ior;
  const hz = dir.z / len / ior;
  const down = Math.sqrt(Math.max(1e-9, 1 - hx * hx - hz * hz));
  const k = thickness / down;
  return { x: point.x + hx * k, z: point.z + hz * k };
}

/** Gerador de números repetível: o que é desenhado com ele sai igual toda vez. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Transition = {
  /** Casas cuja peça não muda. */
  stay: string[];
  /** Peças que andam: a mesma peça sai de `from` e chega em `to`. */
  moves: { from: string; to: string }[];
  /** Peças que somem (capturadas, ou o peão que virou dama). */
  removed: string[];
  /** Peças que aparecem (a dama da promoção, ou a peça capturada ao voltar um lance). */
  added: string[];
};

function distance(a: string, b: string): number {
  const p = squareToXZ(a);
  const q = squareToXZ(b);
  return Math.hypot(p.x - q.x, p.z - q.z);
}

/**
 * Como ir de uma posição para outra mexendo o mínimo: cada peça que chega numa casa
 * vem da peça igual mais próxima que saiu de outra. Assim um lance normal, o roque
 * (rei e torre) e o en passant viram peças andando, em vez de sumirem e reaparecerem.
 */
export function planTransition(prev: Map<string, PieceCode>, next: Map<string, PieceCode>): Transition {
  const stay: string[] = [];
  const gone: string[] = [];
  const arrived: string[] = [];
  for (const [sq, code] of prev) {
    if (next.get(sq) === code) stay.push(sq);
    else gone.push(sq);
  }
  for (const sq of next.keys()) {
    if (prev.get(sq) !== next.get(sq)) arrived.push(sq);
  }
  const moves: { from: string; to: string }[] = [];
  const added: string[] = [];
  for (const to of arrived) {
    const code = next.get(to);
    let best = -1;
    for (let i = 0; i < gone.length; i++) {
      if (prev.get(gone[i]) !== code) continue;
      if (best < 0 || distance(gone[i], to) < distance(gone[best], to)) best = i;
    }
    if (best < 0) {
      added.push(to);
    } else {
      moves.push({ from: gone[best], to });
      gone.splice(best, 1);
    }
  }
  return { stay, moves, removed: gone, added };
}

/** Uma transição pequena (um lance, ou voltar um) anima; trocar de posição inteira não. */
export function isSmallTransition(t: Transition): boolean {
  return t.moves.length <= 2 && t.removed.length <= 2 && t.added.length <= 2;
}

/** Converte '#rgb', '#rrggbb', 'rgb()' ou 'rgba()' em componentes 0–1; null se não reconhecer. */
export function parseColor(css: string): { r: number; g: number; b: number; a: number } | null {
  const s = css.trim().toLowerCase();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(s);
  if (hex) {
    const h = hex[1].length === 3 ? [...hex[1]].map((c) => c + c).join('') : hex[1];
    const n = parseInt(h, 16);
    return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255, a: 1 };
  }
  const fn = /^rgba?\(([^)]+)\)$/.exec(s);
  if (fn) {
    const parts = fn[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    if (parts.length < 3 || parts.some((p) => Number.isNaN(p))) return null;
    return { r: parts[0] / 255, g: parts[1] / 255, b: parts[2] / 255, a: parts[3] ?? 1 };
  }
  return null;
}
