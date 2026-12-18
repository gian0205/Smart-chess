import { useState } from 'react';
import { HashRouter, NavLink, Route, Routes } from 'react-router-dom';
import { isSoundOn, playSound, setSoundOn } from './lib/sound';
import { setTheme, useTheme } from './lib/theme';
import { canUse3D, setBoardStyle, useBoardStyle } from './lib/board-style';
import Home from './pages/Home';
import Puzzles from './pages/Puzzles';
import Play from './pages/Play';
import Analysis from './pages/Analysis';
import Openings from './pages/Openings';
import OpeningDetail from './pages/OpeningDetail';
import History from './pages/History';
import HistoryGame from './pages/HistoryGame';

const SECTIONS = [
  { to: '/jogar', label: 'Jogar', emoji: '♟️' },
  { to: '/problemas', label: 'Problemas', emoji: '🧩' },
  { to: '/analisar', label: 'Analisar', emoji: '🔍' },
  { to: '/aberturas', label: 'Aberturas', emoji: '📚' },
  { to: '/historia', label: 'História', emoji: '📜' },
];

function SoundToggle() {
  const [on, setOn] = useState(isSoundOn);
  return (
    <button
      className="sound-toggle"
      aria-label={on ? 'Desligar som' : 'Ligar som'}
      title={on ? 'Desligar som' : 'Ligar som'}
      onClick={() => {
        setSoundOn(!on);
        setOn(!on);
        if (!on) playSound('move');
      }}
    >
      <svg
        viewBox="0 0 24 24"
        width="20"
        height="20"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4 9h4l5-4v14l-5-4H4z" />
        {on ? <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /> : <path d="M17 9l5 6M22 9l-5 6" />}
      </svg>
    </button>
  );
}

function ThemeToggle() {
  const theme = useTheme();
  const dark = theme === 'dark';
  const label = dark ? 'Usar tema claro' : 'Usar tema escuro';
  return (
    <button
      className="theme-toggle"
      aria-label={label}
      title={label}
      aria-pressed={dark}
      onClick={() => setTheme(dark ? 'light' : 'dark')}
    >
      <svg
        viewBox="0 0 24 24"
        width="20"
        height="20"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {dark ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
          </>
        ) : (
          <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
        )}
      </svg>
    </button>
  );
}

function BoardStyleToggle() {
  const style = useBoardStyle();
  const [unsupported, setUnsupported] = useState(false);
  const is3d = style === '3d';
  const label = unsupported
    ? 'Tabuleiro 3D indisponível: o navegador não tem WebGL'
    : is3d
      ? 'Usar tabuleiro 2D'
      : 'Usar tabuleiro 3D';
  return (
    <button
      className="board-style-toggle"
      aria-label={label}
      title={label}
      aria-pressed={is3d}
      disabled={unsupported}
      onClick={() => {
        if (!is3d && !canUse3D()) {
          setUnsupported(true);
          return;
        }
        setBoardStyle(is3d ? '2d' : '3d');
      }}
    >
      {is3d ? '2D' : '3D'}
    </button>
  );
}

export default function App() {
  return (
    <HashRouter>
      <div className="app-shell">
      <header className="sidebar">
        <NavLink to="/" className="brand">
          <span className="brand-mark" aria-hidden="true">♞</span>
          <span>Smart Chess</span>
        </NavLink>
        <nav>
          {SECTIONS.map((s) => (
            <NavLink key={s.to} to={s.to}>
              <span className="nav-emoji" aria-hidden="true">
                {s.emoji}
              </span>
              <span>{s.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-tools">
          <BoardStyleToggle />
          <ThemeToggle />
          <SoundToggle />
        </div>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/problemas" element={<Puzzles />} />
          <Route path="/jogar" element={<Play />} />
          <Route path="/analisar" element={<Analysis />} />
          <Route path="/analisar/:gameId" element={<Analysis />} />
          <Route path="/aberturas" element={<Openings />} />
          <Route path="/aberturas/:id" element={<OpeningDetail />} />
          <Route path="/historia" element={<History />} />
          <Route path="/historia/:id" element={<HistoryGame />} />
        </Routes>
      </main>
      </div>
    </HashRouter>
  );
}
