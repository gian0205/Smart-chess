import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Chess } from 'chess.js';
import Board from '../components/Board';
import EvalBar, { formatScore } from '../components/EvalBar';
import EvalGraph from '../components/EvalGraph';
import type { GraphPoint } from '../components/EvalGraph';
import MoveList from '../components/MoveList';
import ClassIcon from '../components/ClassIcon';
import type { MoveMark } from '../components/MoveList';
import { Engine } from '../lib/engine';
import type { AnalysisResult } from '../lib/engine';
import { parsePgnSafe } from '../lib/analysis';
import { CLASS_INFO, CLASS_ORDER, reviewGame } from '../lib/review';
import type { GameReview, ReviewedMove } from '../lib/review';
import { playSound, soundForMove } from '../lib/sound';
import { deleteGame, exportData, getGame, getGames, importData } from '../lib/storage';

const START = new Chess().fen();
const DEPTHS = [10, 14, 18];

type Source = {
  title: string;
  startFen: string;
  moves: string[];
  orientation: 'white' | 'black';
  white?: string;
  black?: string;
};

function pvToSan(fen: string, pv: string[], max = 8): string {
  try {
    const c = new Chess(fen);
    const out: string[] = [];
    for (const u of pv.slice(0, max)) {
      const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
      out.push(m.san);
    }
    return out.join(' ');
  } catch {
    return '';
  }
}

function fensFrom(startFen: string, moves: string[]): string[] {
  const c = new Chess(startFen);
  const out = [c.fen()];
  for (const m of moves) {
    c.move(m);
    out.push(c.fen());
  }
  return out;
}

function GamePicker() {
  const navigate = useNavigate();
  const [pgn, setPgn] = useState('');
  const [error, setError] = useState('');
  const [games, setGames] = useState(getGames);
  const [backupMsg, setBackupMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function remove(id: string) {
    if (!window.confirm('Apagar esta partida? Não dá para desfazer.')) return;
    deleteGame(id);
    setGames(getGames());
  }

  function exportBackup() {
    const blob = new Blob([exportData()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `smart-chess-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupMsg({ ok: true, text: 'Backup baixado.' });
  }

  async function importBackup(file: File | undefined) {
    if (!file) return;
    if (!window.confirm('Importar substitui as partidas e o rating atuais por os do arquivo. Continuar?')) return;
    const r = importData(await file.text());
    if (r.ok) {
      setGames(getGames());
      setBackupMsg({ ok: true, text: `Backup importado: ${r.games} ${r.games === 1 ? 'partida importada' : 'partidas importadas'}.` });
    } else {
      setBackupMsg({ ok: false, text: r.error });
    }
  }
  return (
    <section className="page">
      <h1>Analisar</h1>
      <div className="layout">
        <div className="side card">
          <h2 style={{ marginTop: 0 }}>Suas partidas</h2>
          {games.length === 0 && (
            <p className="muted">
              Nenhuma partida salva ainda. <Link to="/jogar">Jogue contra o Stockfish</Link>.
            </p>
          )}
          <ul className="gamelist">
            {games.map((g) => (
              <li key={g.id} className="row" style={{ flexWrap: 'nowrap' }}>
                <button style={{ flex: 1 }} onClick={() => navigate(`/analisar/${g.id}`)}>
                  {new Date(g.date).toLocaleString('pt-BR')} · {g.opponent === 'lua' ? 'Lua' : `nível ${g.level}`} · você de{' '}
                  {g.userColor === 'white' ? 'brancas' : 'pretas'} · {g.result} ({g.reason})
                </button>
                <button
                  aria-label={`Apagar partida de ${new Date(g.date).toLocaleString('pt-BR')}`}
                  title="Apagar partida"
                  onClick={() => remove(g.id)}
                >
                  🗑
                </button>
              </li>
            ))}
          </ul>
          <h3>Backup</h3>
          <p className="muted" style={{ fontSize: '0.9rem' }}>
            Seu progresso fica só neste navegador. Baixe um backup para não perder nada ou para levar a outro
            computador.
          </p>
          <div className="row">
            <button onClick={exportBackup}>Exportar backup</button>
            <label className="button-like">
              Importar backup
              <input
                type="file"
                accept="application/json,.json"
                aria-label="Importar backup"
                style={{ display: 'none' }}
                onChange={(e) => {
                  void importBackup(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
          {backupMsg && (
            <p className={backupMsg.ok ? 'feedback ok' : 'feedback bad'} role="status">
              {backupMsg.text}
            </p>
          )}
        </div>
        <div className="side card">
          <h2 style={{ marginTop: 0 }}>Colar PGN</h2>
          <textarea
            value={pgn}
            onChange={(e) => setPgn(e.target.value)}
            placeholder="1. e4 e5 2. Nf3 Nc6 ..."
            aria-label="PGN"
          />
          {error && <p className="feedback bad">{error}</p>}
          <div className="row" style={{ marginTop: '0.6rem' }}>
            <button
              className="primary"
              onClick={() => {
                const r = parsePgnSafe(pgn);
                if (!r.ok) setError('PGN inválido');
                else navigate('/analisar/pgn', { state: { pgn } });
              }}
            >
              Analisar PGN
            </button>
            <button onClick={() => navigate('/analisar/posicao', { state: { fen: START } })}>
              Tabuleiro livre
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

function Analyzer({ source }: { source: Source }) {
  const fens = useMemo(() => fensFrom(source.startFen, source.moves), [source]);
  const total = fens.length;
  const [ply, setPly] = useState(0);
  const [depth, setDepth] = useState(14);
  const [review, setReview] = useState<GameReview | null>(null);
  const [progress, setProgress] = useState(0);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [variation, setVariation] = useState<{ base: number; moves: string[] } | null>(null);
  const [live, setLive] = useState<{ fen: string; r: AnalysisResult } | null>(null);
  const [orientation, setOrientation] = useState(source.orientation);
  const [showBest, setShowBest] = useState(true);
  const batch = useRef<Engine | null>(null);
  const liveEngine = useRef<Engine | null>(null);
  const prevPly = useRef(0);

  useEffect(() => {
    batch.current = Engine.create();
    liveEngine.current = Engine.create();
    return () => {
      batch.current?.terminate();
      liveEngine.current?.terminate();
    };
  }, []);

  // Revisão da partida inteira.
  useEffect(() => {
    if (source.moves.length === 0) return;
    const ctrl = new AbortController();
    const cancelled = () => ctrl.signal.aborted;
    setReview(null);
    setProgress(0);
    setEngineError(null);
    reviewGame(
      batch.current!,
      source.moves,
      depth,
      (done, _total, partial) => {
        if (cancelled()) return;
        setProgress(done);
        setReview(partial);
      },
      source.startFen,
      ctrl.signal,
    ).catch((err: unknown) => {
      if (cancelled()) return;
      setEngineError(err instanceof Error ? err.message : 'O Stockfish falhou.');
    });
    // Cancelar para a busca atual e descarta o resto da fila.
    return () => ctrl.abort();
  }, [source, depth, attempt]);

  const varFen = useMemo(() => {
    if (!variation) return null;
    const c = new Chess(fens[variation.base]);
    for (const m of variation.moves) c.move(m);
    return c.fen();
  }, [variation, fens]);

  const fen = varFen ?? fens[ply];
  const mainEval = !variation ? review?.positions[ply] : undefined;
  const move: ReviewedMove | undefined = !variation && ply > 0 ? review?.moves[ply - 1] : undefined;

  // Análise ao vivo quando a revisão ainda não chegou na posição (ou numa variante).
  useEffect(() => {
    if (mainEval) return;
    // Sair da posição cancela o pedido: navegar rápido não enche a fila do motor.
    const ctrl = new AbortController();
    setLive(null);
    liveEngine.current
      ?.analyze(fen, depth, 1, ctrl.signal)
      .then((r) => !ctrl.signal.aborted && setLive({ fen, r }))
      .catch((err: unknown) => {
        if (ctrl.signal.aborted) return;
        setEngineError(err instanceof Error ? err.message : 'O Stockfish falhou.');
      });
    return () => ctrl.abort();
  }, [fen, depth, mainEval, attempt]);

  const shown: Partial<AnalysisResult> = mainEval ?? (live && live.fen === fen ? live.r : {});

  // Teclado: ← → Home End.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT') return;
      const map: Record<string, (p: number) => number> = {
        ArrowLeft: (p) => Math.max(0, p - 1),
        ArrowRight: (p) => Math.min(total - 1, p + 1),
        Home: () => 0,
        End: () => total - 1,
      };
      const f = map[e.key];
      if (!f) return;
      e.preventDefault();
      setVariation(null);
      setPly(f);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [total]);

  // Som ao avançar um lance.
  useEffect(() => {
    if (ply === prevPly.current + 1 && ply > 0) {
      try {
        const c = new Chess(fens[ply - 1]);
        const m = c.move(source.moves[ply - 1]);
        playSound(soundForMove(m, c));
      } catch {
        /* nada */
      }
    }
    prevPly.current = ply;
  }, [ply, fens, source.moves]);

  function go(p: number) {
    setVariation(null);
    setPly(Math.max(0, Math.min(total - 1, p)));
  }

  function onMove(from: string, to: string, promotion?: string): boolean {
    const c = new Chess(fen);
    let m;
    try {
      m = c.move({ from, to, promotion });
    } catch {
      playSound('illegal');
      return false;
    }
    playSound(soundForMove(m, c));
    if (!variation && source.moves[ply] === m.san) {
      prevPly.current = ply + 1;
      setPly(ply + 1);
      return true;
    }
    setVariation((v) => (v ? { ...v, moves: [...v.moves, m.san] } : { base: ply, moves: [m.san] }));
    return true;
  }

  const lastMove = useMemo((): [string, string] | undefined => {
    const c = new Chess(source.startFen);
    const list = variation ? [...source.moves.slice(0, variation.base), ...variation.moves] : source.moves.slice(0, ply);
    let last: [string, string] | undefined;
    for (const m of list) {
      const mv = c.move(m);
      last = [mv.from, mv.to];
    }
    return last;
  }, [source, ply, variation]);

  const marks: MoveMark[] = [null, ...(review?.moves ?? []).map((m) => ({ ...CLASS_INFO[m.classification] }))];
  const points: GraphPoint[] = (review?.positions ?? []).map((p, i) => {
    const m = review?.moves[i - 1];
    const bad =
      m && ['imprecisao', 'erro', 'perdido', 'capivarada', 'brilhante', 'excelente', 'traicoeiro'].includes(m.classification);
    return { score: p.score, color: bad ? CLASS_INFO[m.classification].color : undefined };
  });

  const goodClasses = ['melhor', 'livro', 'brilhante', 'excelente'];
  let arrows: [string, string][] = [];
  if (move && showBest && move.bestUci && !goodClasses.includes(move.classification) && move.bestUci !== move.uci) {
    arrows = [[move.bestUci.slice(0, 2), move.bestUci.slice(2, 4)]];
  } else if (!move && shown.bestMove) {
    arrows = [[shown.bestMove.slice(0, 2), shown.bestMove.slice(2, 4)]];
  }
  const badge = move
    ? { square: move.to, symbol: CLASS_INFO[move.classification].symbol, color: CLASS_INFO[move.classification].color }
    : undefined;
  const analyzing = source.moves.length > 0 && progress < total && !engineError;

  return (
    <section className="page">
      <h1>{source.title}</h1>
      <div className="layout">
        <div className="board-row">
          <EvalBar score={shown.score} orientation={orientation} />
          <Board
            fen={fen}
            orientation={orientation}
            onMove={onMove}
            arrows={arrows}
            lastMove={lastMove}
            badge={badge}
          />
        </div>
        <div className="side">
          {engineError && (
            <div className="card" role="alert">
              <div className="feedback bad">{engineError}</div>
              <button className="primary" style={{ marginTop: '0.4rem' }} onClick={() => {
                  setEngineError(null);
                  setAttempt((a) => a + 1);
                }}>
                Tentar de novo
              </button>
            </div>
          )}
          {source.moves.length > 0 && (
            <div className="card">
              <div className="row" style={{ justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                <strong>Revisão da partida</strong>
                <label className="row">
                  Profundidade
                  <select value={depth} onChange={(e) => setDepth(Number(e.target.value))}>
                    {DEPTHS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {analyzing && (
                <div style={{ marginBottom: '0.6rem' }}>
                  <div className="muted">
                    Analisando… {progress}/{total} posições
                  </div>
                  <div className="progress">
                    <div style={{ width: `${(progress / total) * 100}%` }} />
                  </div>
                </div>
              )}
              <div className="muted" style={{ textAlign: 'center' }}>Precisão</div>
              <div className="review-head">
                <div>
                  <div className="muted">{source.white ?? 'Brancas'}</div>
                  <div className="acc white">{review?.accuracy.white?.toFixed(1) ?? '—'}</div>
                </div>
                <div>
                  <div className="muted">{source.black ?? 'Pretas'}</div>
                  <div className="acc black">{review?.accuracy.black?.toFixed(1) ?? '—'}</div>
                </div>
              </div>
              <table className="review-table" aria-label="Resumo da partida" style={{ marginTop: '0.6rem' }}>
                <thead className="sr-only">
                  <tr>
                    <th>Classificação</th>
                    <th>{source.white ?? 'Brancas'}</th>
                    <th>Ícone</th>
                    <th>{source.black ?? 'Pretas'}</th>
                  </tr>
                </thead>
                <tbody>
                  {CLASS_ORDER.map((c) => (
                    <tr key={c} title={CLASS_INFO[c].definition}>
                      <td className="label">{CLASS_INFO[c].label}</td>
                      <td className="n" style={{ color: CLASS_INFO[c].color }}>
                        {review?.counts.white[c] ?? 0}
                      </td>
                      <td className="icon">
                        <ClassIcon c={c} />
                      </td>
                      <td className="n" style={{ color: CLASS_INFO[c].color }}>
                        {review?.counts.black[c] ?? 0}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <details className="class-legend">
                <summary>O que significa cada classificação?</summary>
                <dl>
                  {CLASS_ORDER.map((c) => (
                    <div key={c}>
                      <dt>
                        <ClassIcon c={c} size={1.15} /> {CLASS_INFO[c].label}
                      </dt>
                      <dd>{CLASS_INFO[c].definition}</dd>
                    </div>
                  ))}
                </dl>
                <p className="muted">
                  Os pontos percentuais são da chance de vitória de quem jogou, calculada a partir da avaliação do
                  Stockfish. São estimativas do Smart Chess, não cópias de outras plataformas.
                </p>
              </details>
            </div>
          )}

          <div className="card">
            {move ? (
              <div className="move-card">
                <ClassIcon c={move.classification} size={2.3} />
                <div>
                  <div>{move.comment}</div>
                  {move.bestLineSan.length > 0 && !goodClasses.includes(move.classification) && (
                    <div className="muted" style={{ marginTop: '0.3rem' }}>
                      Melhor linha: {move.bestLineSan.join(' ')}
                    </div>
                  )}
                  <label className="row muted" style={{ marginTop: '0.4rem', fontSize: '0.85rem' }}>
                    <input type="checkbox" checked={showBest} onChange={(e) => setShowBest(e.target.checked)} />
                    Mostrar seta do melhor lance
                  </label>
                </div>
              </div>
            ) : (
              <div>
                <strong style={{ fontSize: '1.2rem' }}>{formatScore(shown.score)}</strong>
                <div className="muted" style={{ marginTop: '0.3rem' }}>
                  Melhor linha: {shown.pv ? pvToSan(fen, shown.pv) || '—' : 'calculando…'}
                </div>
                {source.moves.length > 0 && ply > 0 && !variation && (
                  <div className="muted">Aguardando a revisão deste lance…</div>
                )}
              </div>
            )}
            {variation && (
              <div style={{ marginTop: '0.6rem' }}>
                <div>Variante: {variation.moves.join(' ')}</div>
                <button onClick={() => setVariation(null)} style={{ marginTop: '0.4rem' }}>
                  Voltar à partida
                </button>
              </div>
            )}
          </div>

          {source.moves.length > 0 && (
            <>
              <EvalGraph points={points} total={total} current={ply} onSelect={go} />
              <div className="card">
                <div className="row">
                  <button onClick={() => go(0)} aria-label="Início">⏮</button>
                  <button onClick={() => go(ply - 1)} aria-label="Anterior">◀</button>
                  <button onClick={() => go(ply + 1)} aria-label="Próximo">▶</button>
                  <button onClick={() => go(total - 1)} aria-label="Fim">⏭</button>
                  <button onClick={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))}>Virar</button>
                </div>
                <MoveList
                  moves={source.moves}
                  marks={marks}
                  current={variation ? -1 : ply}
                  onSelect={go}
                  startFen={source.startFen}
                />
              </div>
            </>
          )}
          <Link to="/analisar">← Outras partidas</Link>
        </div>
      </div>
    </section>
  );
}

export default function Analysis() {
  const { gameId } = useParams();
  const location = useLocation();
  const state = (location.state ?? {}) as { fen?: string; pgn?: string };

  const source = useMemo((): Source | null | 'invalid' => {
    if (!gameId) {
      if (state.fen) {
        return { title: 'Análise de posição', startFen: state.fen, moves: [], orientation: state.fen.split(' ')[1] === 'b' ? 'black' : 'white' };
      }
      return null;
    }
    if (gameId === 'posicao') {
      const fen = state.fen ?? START;
      return { title: 'Análise de posição', startFen: fen, moves: [], orientation: fen.split(' ')[1] === 'b' ? 'black' : 'white' };
    }
    if (gameId === 'pgn') {
      const r = parsePgnSafe(state.pgn ?? '');
      if (!r.ok) return 'invalid';
      return {
        title: 'Revisão de PGN',
        startFen: r.startFen ?? START,
        moves: r.moves,
        orientation: 'white',
        white: r.headers.White,
        black: r.headers.Black,
      };
    }
    const g = getGame(gameId);
    if (!g) return 'invalid';
    const r = parsePgnSafe(g.pgn);
    if (!r.ok) return 'invalid';
    return {
      title: g.opponent === 'lua' ? 'Partida contra a Lua' : `Partida contra o Stockfish nível ${g.level}`,
      startFen: r.startFen ?? START,
      moves: r.moves,
      orientation: g.userColor,
      white: r.headers.White,
      black: r.headers.Black,
    };
  }, [gameId, state.fen, state.pgn]);

  if (source === null) return <GamePicker />;
  if (source === 'invalid') {
    return (
      <section className="page">
        <h1>Analisar</h1>
        <p className="feedback bad">Partida não encontrada ou PGN inválido.</p>
        <Link to="/analisar">Voltar</Link>
      </section>
    );
  }
  return <Analyzer key={`${gameId}-${source.startFen}`} source={source} />;
}
