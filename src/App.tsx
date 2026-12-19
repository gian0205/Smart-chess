import { useEffect, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import { HashRouter, Link, NavLink, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { isSoundOn, playSound, setSoundOn } from './lib/sound';
import { setTheme, useTheme } from './lib/theme';
import { canUse3D, setBoardStyle, useBoardStyle } from './lib/board-style';
import { bootKit } from './lib/kit';
import { MAIN_ACTION } from './lib/site';
import Home, { HomeFooter } from './pages/Home';
import Puzzles from './pages/Puzzles';
import Play from './pages/Play';
import Analysis from './pages/Analysis';
import Openings from './pages/Openings';
import OpeningDetail from './pages/OpeningDetail';
import History from './pages/History';
import HistoryGame from './pages/HistoryGame';

const SECTIONS = [
  { to: '/jogar', label: 'Jogar' },
  { to: '/problemas', label: 'Problemas' },
  { to: '/analisar', label: 'Analisar' },
  { to: '/aberturas', label: 'Aberturas' },
  { to: '/historia', label: 'História' },
];

const ICON = {
  width: 20,
  height: 20,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
};

function SoundToggle() {
  const [on, setOn] = useState(isSoundOn);
  const label = on ? 'Desligar som' : 'Ligar som';
  return (
    <button
      type="button"
      className="setting"
      onClick={() => {
        setSoundOn(!on);
        setOn(!on);
        if (!on) playSound('move');
      }}
    >
      <svg {...ICON}>
        <path d="M4 9h4l5-4v14l-5-4H4z" />
        {on ? <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /> : <path d="M17 9l5 6M22 9l-5 6" />}
      </svg>
      <span>{label}</span>
    </button>
  );
}

function ThemeToggle() {
  const dark = useTheme() === 'dark';
  return (
    <button type="button" className="setting" aria-pressed={dark} onClick={() => setTheme(dark ? 'light' : 'dark')}>
      <svg {...ICON}>
        {dark ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
          </>
        ) : (
          <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
        )}
      </svg>
      <span>{dark ? 'Usar tema claro' : 'Usar tema escuro'}</span>
    </button>
  );
}

function BoardStyleToggle() {
  const is3d = useBoardStyle() === '3d';
  const [unsupported, setUnsupported] = useState(false);
  const label = unsupported
    ? 'Tabuleiro 3D indisponível: o navegador não tem WebGL'
    : is3d
      ? 'Usar tabuleiro 2D'
      : 'Usar tabuleiro 3D';
  return (
    <button
      type="button"
      className="setting"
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
      <svg {...ICON}>
        {is3d ? (
          <path d="M4 4h16v16H4zM4 12h16M12 4v16" />
        ) : (
          <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5" />
        )}
      </svg>
      <span>{label}</span>
    </button>
  );
}

/** Ajustes do app (tabuleiro, tema, som) num painel que abre do botão do menu; no celular, dentro do menu. */
function Settings() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  return (
    <div className="settings" ref={box} data-open={open ? '' : undefined}>
      <button
        ref={button}
        type="button"
        className="settings__button"
        aria-expanded={open}
        aria-controls="ajustes"
        aria-label="Ajustes"
        title="Ajustes"
        onClick={() => setOpen(!open)}
      >
        <svg {...ICON}>
          <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
          <circle cx="15" cy="7" r="2" />
          <circle cx="9" cy="17" r="2" />
        </svg>
      </button>
      <div className="settings__panel" id="ajustes" role="group" aria-label="Ajustes">
        <BoardStyleToggle />
        <ThemeToggle />
        <SoundToggle />
      </div>
    </div>
  );
}

/** Volta a página ao topo. */
function toTop() {
  const el = document.scrollingElement;
  if (el) el.scrollTop = 0;
}

/** As telas do app (tudo menos a página inicial): o conteúdo sob o menu fixo, nas margens da página. */
function AppPage() {
  return (
    <div className="app-page">
      <div className="wrap">
        <Outlet />
      </div>
    </div>
  );
}

function Shell() {
  const { pathname } = useLocation();
  const home = pathname === '/';
  // O kit de design se liga ao que já está na página: carrega depois da primeira tela.
  useEffect(() => {
    bootKit();
  }, []);
  // Cada tela abre do topo, como uma página nova.
  useEffect(() => {
    toTop();
  }, [pathname]);
  // Pular para o conteúdo sem mudar o endereço: a âncora #top viraria uma rota.
  const skip = (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    const main = document.getElementById('top');
    main?.focus({ preventScroll: true });
    toTop();
  };
  return (
    <>
      <header className="nav nav--centre">
        <div className="wrap nav__bar">
          <a className="skip-link" href="#top" onClick={skip}>
            Pular para o conteúdo
          </a>
          {/* "./" recarrega a página inicial, onde o kit liga a entrada do herói e os momentos */}
          <a className="nav__logo" href="./">
            <span className="mark" data-mark="stack" aria-hidden="true" />
            Smart Chess
          </a>
          <nav className="nav__links" aria-label="Principal">
            {SECTIONS.map((s) => (
              <div className="nav__item" key={s.to}>
                <NavLink className="nav__link" to={s.to}>
                  {s.label}
                </NavLink>
              </div>
            ))}
          </nav>
          <div className="nav__actions">
            <Settings />
            <Link className="btn btn--primary" to="/jogar">
              {MAIN_ACTION}
            </Link>
          </div>
          <button className="nav__toggle" type="button" aria-expanded="false" aria-label="Menu">
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              <path d="M2 5h14M2 13h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      </header>
      <main id="top" tabIndex={-1}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route element={<AppPage />}>
            <Route path="/problemas" element={<Puzzles />} />
            <Route path="/jogar" element={<Play />} />
            <Route path="/analisar" element={<Analysis />} />
            <Route path="/analisar/:gameId" element={<Analysis />} />
            <Route path="/aberturas" element={<Openings />} />
            <Route path="/aberturas/:id" element={<OpeningDetail />} />
            <Route path="/historia" element={<History />} />
            <Route path="/historia/:id" element={<HistoryGame />} />
          </Route>
        </Routes>
      </main>
      {home && <HomeFooter />}
    </>
  );
}

export default function App() {
  return (
    <HashRouter>
      <Shell />
    </HashRouter>
  );
}
