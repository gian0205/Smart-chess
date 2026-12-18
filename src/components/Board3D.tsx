import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { parseBoard } from '../lib/board3d';
import { setBoard3DTheme, useBoard3DTheme } from '../lib/board-style';
import { ChessScene } from './board3d/ChessScene';
import type { SceneHandlers } from './board3d/ChessScene';
import { PromotionPicker, useBoardInteraction } from './board-shared';
import type { BoardProps, Side } from './board-shared';

export default function Board3D({
  fen,
  orientation,
  onMove,
  arrows,
  highlights,
  lastMove,
  badge,
  onUnavailable,
}: BoardProps & { onUnavailable?: () => void }) {
  const { interactive, turn, selected, targets, pending, attempt, clickSquare, choosePromotion, cancelPromotion } =
    useBoardInteraction(fen, onMove);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const badgeRef = useRef<HTMLSpanElement>(null);
  const [scene, setScene] = useState<ChessScene | null>(null);
  const [zoomLimits, setZoomLimits] = useState({ canIn: true, canOut: true });
  const pieces = useMemo(() => parseBoard(fen), [fen]);
  const theme = useBoard3DTheme();
  const glass = theme === 'vidro';

  // A cena é criada uma vez por conjunto; ela chama sempre a versão mais nova destes tratadores.
  const handlers = useRef<SceneHandlers>({ canDrag: () => false, onSquareClick: () => {}, onDrop: () => false });
  const unavailable = useRef(onUnavailable);
  useLayoutEffect(() => {
    const colorAt = (sq: string): Side | null => (pieces.get(sq)?.[0] as Side | undefined) ?? null;
    handlers.current = {
      canDrag: (sq) => interactive && colorAt(sq) === turn,
      onSquareClick: (sq) => clickSquare(sq, colorAt(sq)),
      onDrop: (from, to) => attempt(from, to),
    };
    unavailable.current = onUnavailable;
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let s: ChessScene;
    try {
      s = new ChessScene(
        canvas,
        {
          canDrag: (sq) => handlers.current.canDrag(sq),
          onSquareClick: (sq) => handlers.current.onSquareClick(sq),
          onDrop: (from, to) => handlers.current.onDrop(from, to),
        },
        theme,
      );
    } catch (error) {
      console.warn('Sem WebGL para o tabuleiro 3D; usando o 2D.', error);
      unavailable.current?.();
      return;
    }
    s.onBadge = (x, y, visible) => {
      const el = badgeRef.current;
      if (!el) return;
      el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
      el.style.visibility = visible ? 'visible' : 'hidden';
    };
    s.onZoomLimits = (canIn, canOut) => setZoomLimits({ canIn, canOut });
    setScene(s);
    return () => {
      s.dispose();
      setScene(null);
    };
    // Trocar de conjunto refaz a cena inteira, num canvas novo (ver `key` no canvas).
  }, [theme]);

  useEffect(() => {
    scene?.setOrientation(orientation);
  }, [scene, orientation]);

  useEffect(() => {
    scene?.setPosition(fen);
  }, [scene, fen]);

  // Chaves de texto, como no 2D: arrays novos com o mesmo conteúdo não redesenham o tampo.
  const lastKey = lastMove?.join(',') ?? '';
  const highKey = (highlights ?? []).join(',');
  const targetKey = targets.join(',');
  useEffect(() => {
    if (!scene) return;
    scene.setLook({
      lastMove: lastKey ? lastKey.split(',') : [],
      highlights: highKey ? highKey.split(',') : [],
      selected,
      targets: targetKey ? targetKey.split(',') : [],
    });
  }, [scene, lastKey, highKey, selected, targetKey]);

  const arrowKey = (arrows ?? []).map((a) => a.join('-')).join(',');
  useEffect(() => {
    if (!scene) return;
    const list = arrowKey ? arrowKey.split(',').map((a) => a.split('-') as [string, string]) : [];
    // Sobre o vidro azulado a seta ciano some; ali ela é âmbar.
    scene.setArrows(list, glass ? 'rgba(255, 176, 60, 0.85)' : 'rgba(90, 220, 240, 0.8)');
  }, [scene, arrowKey, glass]);

  const badgeSquare = badge?.square ?? null;
  useEffect(() => {
    scene?.setBadge(badgeSquare);
  }, [scene, badgeSquare]);

  const themeLabel = glass ? 'Usar o conjunto dark fantasy' : 'Usar o conjunto de vidro';
  return (
    <div className={`board-wrap board-3d board-3d-${theme}`}>
      <canvas
        key={theme}
        ref={canvasRef}
        className="board3d-canvas"
        role="img"
        aria-label={`Tabuleiro 3D, ${orientation === 'white' ? 'brancas' : 'pretas'} embaixo`}
        title="Arraste o fundo para girar · roda do mouse ou pinça para aproximar · botão direito para mover a vista"
      />
      {badge && (
        <span
          ref={badgeRef}
          className="sq-badge sq-badge-3d"
          style={{ background: badge.color }}
          aria-label={`Classificação ${badge.symbol}`}
        >
          {badge.symbol}
        </span>
      )}
      <div className="board3d-tools" role="group" aria-label="Câmera e conjunto do tabuleiro">
        <button
          type="button"
          className="board3d-tool"
          onClick={() => scene?.zoomBy(1)}
          disabled={!scene || !zoomLimits.canIn}
          aria-label="Aproximar"
          title="Aproximar"
        >
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
        <button
          type="button"
          className="board3d-tool"
          onClick={() => scene?.zoomBy(-1)}
          disabled={!scene || !zoomLimits.canOut}
          aria-label="Afastar"
          title="Afastar"
        >
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M5 12h14" />
          </svg>
        </button>
        <button
          type="button"
          className="board3d-tool"
          onClick={() => scene?.resetView()}
          disabled={!scene}
          aria-label="Voltar a câmera para a vista inicial"
          title="Voltar a câmera para a vista inicial"
        >
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 12a8 8 0 1 0 2.3-5.6" />
            <path d="M4 4v4h4" />
          </svg>
        </button>
        <button
          type="button"
          className="board3d-tool board3d-theme"
          onClick={() => setBoard3DTheme(glass ? 'dark-fantasy' : 'vidro')}
          aria-label={themeLabel}
          title={themeLabel}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            {glass ? (
              // Chama: o conjunto dark fantasy.
              <path d="M12 3c.6 3.4 5 5.4 5 10a5 5 0 0 1-10 0c0-1.9.9-3.2 2-4 .1 1.5.8 2.5 2 3-.2-3.1-.6-6.1 1-9z" />
            ) : (
              // Pedra lapidada: o conjunto de vidro.
              <>
                <path d="M7 4h10l4 5.5L12 20 3 9.5z" />
                <path d="M3 9.5h18M9.5 4 8 9.5 12 20l4-10.5L14.5 4" />
              </>
            )}
          </svg>
        </button>
      </div>
      {pending && <PromotionPicker turn={turn} onChoose={choosePromotion} onCancel={cancelPromotion} />}
    </div>
  );
}
