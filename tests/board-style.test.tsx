import { act, render, renderHook } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { getBoard3DTheme, getBoardStyle, setBoard3DTheme, setBoardStyle, useBoard3DTheme } from '../src/lib/board-style';

vi.mock('../src/components/Board3D', () => ({
  // Sem WebGL no jsdom: o 3D avisa que não dá e o invólucro volta ao 2D.
  default: ({ onUnavailable }: { onUnavailable?: () => void }) => {
    onUnavailable?.();
    return null;
  },
}));

const FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('Board: escolha 2D/3D', () => {
  it('uses the 2D board by default', async () => {
    const { default: Board } = await import('../src/components/Board');
    render(<Board fen={FEN} orientation="white" />);
    expect(getBoardStyle()).toBe('2d');
    expect(document.querySelector('[data-square="e2"]')).not.toBeNull();
  });

  it('falls back to 2D and resets the choice when 3D is unavailable', async () => {
    const { default: Board } = await import('../src/components/Board');
    setBoardStyle('3d');
    render(<Board fen={FEN} orientation="white" />);
    await vi.waitFor(() => expect(document.querySelector('[data-square="e2"]')).not.toBeNull());
    expect(getBoardStyle()).toBe('2d');
  });
});

describe('Board: conjunto do 3D', () => {
  it('starts with the dark fantasy set and remembers the choice', () => {
    expect(getBoard3DTheme()).toBe('dark-fantasy');
    setBoard3DTheme('vidro');
    expect(getBoard3DTheme()).toBe('vidro');
    expect(JSON.parse(localStorage.getItem('xadrez:v1:board3dTheme')!)).toBe('vidro');
    setBoard3DTheme('dark-fantasy');
    expect(getBoard3DTheme()).toBe('dark-fantasy');
  });

  it('ignores a saved value it does not know', () => {
    localStorage.setItem('xadrez:v1:board3dTheme', JSON.stringify('cristal'));
    expect(getBoard3DTheme()).toBe('dark-fantasy');
  });

  it('tells the components when the set changes', () => {
    const { result } = renderHook(() => useBoard3DTheme());
    expect(result.current).toBe('dark-fantasy');
    act(() => setBoard3DTheme('vidro'));
    expect(result.current).toBe('vidro');
    act(() => setBoard3DTheme('dark-fantasy'));
    expect(result.current).toBe('dark-fantasy');
  });

  it('does not change the 2D/3D choice', () => {
    setBoardStyle('3d');
    setBoard3DTheme('vidro');
    expect(getBoardStyle()).toBe('3d');
    setBoardStyle('2d');
    expect(getBoard3DTheme()).toBe('vidro');
    setBoard3DTheme('dark-fantasy');
  });
});
