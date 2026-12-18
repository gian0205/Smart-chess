import { describe, it, expect } from 'vitest';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { isSmallTransition, knightYaw, parseBoard, parseColor, planTransition, squareToXZ, xzToSquare } from '../src/lib/board3d';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('tabuleiro 3D: posição e coordenadas', () => {
  it('reads the pieces of a FEN by square', () => {
    const b = parseBoard(START);
    expect(b.size).toBe(32);
    expect(b.get('e1')).toBe('wk');
    expect(b.get('d8')).toBe('bq');
    expect(b.get('g1')).toBe('wn');
    expect(b.get('e4')).toBeUndefined();
  });

  it('maps squares to the scene and back', () => {
    expect(squareToXZ('a1')).toEqual({ x: -3.5, z: -3.5 });
    expect(squareToXZ('h8')).toEqual({ x: 3.5, z: 3.5 });
    for (const sq of ['a1', 'e4', 'h8', 'c7']) {
      const { x, z } = squareToXZ(sq);
      expect(xzToSquare(x + 0.3, z - 0.3)).toBe(sq);
    }
    expect(xzToSquare(4.2, 0)).toBeNull();
    expect(xzToSquare(0, -4.01)).toBeNull();
  });
});

describe('tabuleiro 3D: para onde o cavalo olha', () => {
  /** Direção do focinho depois do giro, pela conta do próprio Babylon.js. */
  const facing = (color: 'w' | 'b', nose: 1 | -1) =>
    Vector3.TransformNormal(new Vector3(nose, 0, 0), Matrix.RotationY(knightYaw(color, nose)));

  it('turns each knight towards the opponent, whichever way the template faces', () => {
    for (const nose of [1, -1] as const) {
      // As brancas ficam em z negativo: a frente delas é +z, a das pretas é −z.
      const white = facing('w', nose);
      expect(white.x).toBeCloseTo(0);
      expect(white.z).toBeCloseTo(1);
      const black = facing('b', nose);
      expect(black.x).toBeCloseTo(0);
      expect(black.z).toBeCloseTo(-1);
    }
  });
});

describe('tabuleiro 3D: transição entre posições', () => {
  const plan = (a: string, b: string) => planTransition(parseBoard(a), parseBoard(b));

  it('turns a normal move into one piece moving', () => {
    const t = plan(START, 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1');
    expect(t.moves).toEqual([{ from: 'e2', to: 'e4' }]);
    expect(t.removed).toEqual([]);
    expect(t.added).toEqual([]);
    expect(t.stay).toHaveLength(31);
    expect(isSmallTransition(t)).toBe(true);
  });

  it('moves both king and rook when castling', () => {
    const t = plan('4k3/8/8/8/8/8/8/4K2R w K - 0 1', '4k3/8/8/8/8/8/8/5RK1 b - - 1 1');
    expect(t.moves).toEqual(
      expect.arrayContaining([
        { from: 'e1', to: 'g1' },
        { from: 'h1', to: 'f1' },
      ]),
    );
    expect(t.removed).toEqual([]);
  });

  it('removes the captured piece, also en passant', () => {
    const t = plan('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', '4k3/8/3P4/8/8/8/8/4K3 b - - 0 1');
    expect(t.moves).toEqual([{ from: 'e5', to: 'd6' }]);
    expect(t.removed).toEqual(['d5']);
  });

  it('swaps the pawn for the new piece on promotion', () => {
    const t = plan('8/4P3/8/8/8/8/k7/4K3 w - - 0 1', '4Q3/8/8/8/8/8/k7/4K3 b - - 0 1');
    expect(t.moves).toEqual([]);
    expect(t.removed).toEqual(['e7']);
    expect(t.added).toEqual(['e8']);
  });

  it('does not animate a jump to an unrelated position', () => {
    expect(isSmallTransition(plan('8/8/8/8/8/8/k7/4K3 w - - 0 1', START))).toBe(false);
  });
});

describe('tabuleiro 3D: cores do CSS', () => {
  it('parses hex and rgba colors', () => {
    expect(parseColor('#fff')).toEqual({ r: 1, g: 1, b: 1, a: 1 });
    expect(parseColor(' #24282d ')).toEqual({ r: 0x24 / 255, g: 0x28 / 255, b: 0x2d / 255, a: 1 });
    expect(parseColor('rgba(31, 58, 138, 0.8)')).toEqual({ r: 31 / 255, g: 58 / 255, b: 138 / 255, a: 0.8 });
    expect(parseColor('var(--x)')).toBeNull();
  });
});
