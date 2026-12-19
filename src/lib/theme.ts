import { useSyncExternalStore } from 'react';
import { loadJSON, saveJSON } from './storage';

export type Theme = 'light' | 'dark';

const listeners = new Set<() => void>();

/** A cor do fundo de cada tema, para a barra do navegador no celular (meta theme-color). */
const GROUND: Record<Theme, string> = { dark: '#0a0d14', light: '#f4f6f9' };

/** Tema salvo; sem escolha salva, o escuro, que é a paleta do site (noite e azul-céu). */
export function getTheme(): Theme {
  return loadJSON<Theme | null>('theme', null) === 'light' ? 'light' : 'dark';
}

/**
 * Marca o tema no <html>: o CSS troca a paleta por [data-theme], e data-tone diz ao kit de design
 * (public/assets) se o fundo é escuro ou claro, como o system.js faz na carga.
 */
export function applyTheme(theme: Theme = getTheme()): void {
  const html = document.documentElement;
  html.dataset.theme = theme;
  html.dataset.tone = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', GROUND[theme]);
}

export function setTheme(theme: Theme): void {
  saveJSON('theme', theme);
  applyTheme(theme);
  listeners.forEach((l) => l());
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, getTheme, () => 'dark');
}
