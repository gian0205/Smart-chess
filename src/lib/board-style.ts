import { useSyncExternalStore } from 'react';
import { loadJSON, saveJSON } from './storage';

/** Como o tabuleiro é desenhado. O 2D é o padrão: leve, acessível e funciona em qualquer navegador. */
export type BoardStyle = '2d' | '3d';

const listeners = new Set<() => void>();

export function getBoardStyle(): BoardStyle {
  return loadJSON<unknown>('boardStyle', '2d') === '3d' ? '3d' : '2d';
}

export function setBoardStyle(style: BoardStyle): void {
  saveJSON('boardStyle', style);
  listeners.forEach((l) => l());
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useBoardStyle(): BoardStyle {
  return useSyncExternalStore(subscribe, getBoardStyle, () => '2d');
}

/** Conjunto de peças e tabuleiro do 3D: o dark fantasy (padrão) ou o de vidro. */
export type Board3DTheme = 'dark-fantasy' | 'vidro';

export function getBoard3DTheme(): Board3DTheme {
  return loadJSON<unknown>('board3dTheme', 'dark-fantasy') === 'vidro' ? 'vidro' : 'dark-fantasy';
}

export function setBoard3DTheme(theme: Board3DTheme): void {
  saveJSON('board3dTheme', theme);
  listeners.forEach((l) => l());
}

export function useBoard3DTheme(): Board3DTheme {
  return useSyncExternalStore(subscribe, getBoard3DTheme, () => 'dark-fantasy');
}

/** O 3D precisa de WebGL; sem ele (navegador antigo, aceleração desligada) fica o 2D. */
export function canUse3D(): boolean {
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') ?? c.getContext('webgl'));
  } catch {
    return false;
  }
}
