import { Component, lazy, Suspense, useState } from 'react';
import type { ReactNode } from 'react';
import { setBoardStyle, useBoard3DTheme, useBoardStyle } from '../lib/board-style';
import Board2D from './Board2D';
import type { BoardProps } from './board-shared';

export type { BoardProps } from './board-shared';

// O Babylon.js é grande: só baixa quem escolher o tabuleiro 3D.
const Board3D = lazy(() => import('./Board3D'));

/** Se o 3D falhar ao carregar (ex.: sem internet para baixar o pedaço do 3D), volta ao 2D. */
class Fallback extends Component<{ fallback: ReactNode; onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.warn('Tabuleiro 3D indisponível; usando o 2D.', error);
    this.props.onError();
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export default function Board(props: BoardProps) {
  const style = useBoardStyle();
  const theme = useBoard3DTheme();
  const [failed, setFailed] = useState(false);
  if (style !== '3d' || failed) return <Board2D {...props} />;
  const fail = () => {
    setFailed(true);
    setBoardStyle('2d');
  };
  return (
    <Fallback fallback={<Board2D {...props} />} onError={fail}>
      <Suspense
        fallback={
          <div className={`board-wrap board-3d board-3d-${theme} board-loading`} aria-busy="true">
            Carregando tabuleiro 3D…
          </div>
        }
      >
        <Board3D {...props} onUnavailable={fail} />
      </Suspense>
    </Fallback>
  );
}
