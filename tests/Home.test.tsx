import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect } from 'vitest';
import Home, { HomeFooter } from '../src/pages/Home';

describe('Home', () => {
  it('diz o que o site é e leva a cada tela do app', () => {
    render(
      <MemoryRouter>
        <Home />
        <HomeFooter />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Smart Chess, xadrez em 3D' })).toBeInTheDocument();
    // a ação principal no herói e no fecho, com as mesmas palavras
    expect(screen.getAllByRole('link', { name: 'Jogar uma partida' })).toHaveLength(2);
    for (const to of ['/problemas', '/jogar', '/analisar', '/aberturas', '/historia']) {
      expect(document.querySelector(`a[href="${to}"]`)).not.toBeNull();
    }
    expect(screen.getAllByText(/Lichess/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/GPL-3.0/).length).toBeGreaterThan(0);
  });

  it('mostra os dois tabuleiros 3D e as telas reais do app', () => {
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    );
    expect(screen.getByAltText(/tabuleiro de vidro do Smart Chess/)).toHaveAttribute('src', expect.stringContaining('heroi-vidro.webp'));
    expect(screen.getByAltText(/tabuleiro 3D dark fantasy/)).toHaveAttribute('src', expect.stringContaining('tabuleiro-3d-dark-fantasy.webp'));
    for (const tela of ['tela-jogar', 'tela-problemas', 'tela-revisao', 'tela-abertura']) {
      expect(document.querySelector(`img[src*="${tela}.webp"]`)).not.toBeNull();
    }
  });
});
