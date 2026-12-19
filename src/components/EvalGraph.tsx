import { scoreToCp, winChance } from '../lib/analysis';
import type { Score } from '../lib/engine';

const W = 300;
const H = 80;

export type GraphPoint = { score: Score; color?: string };

export default function EvalGraph({
  points,
  total,
  current,
  onSelect,
}: {
  points: GraphPoint[];
  total: number;
  current: number;
  onSelect: (ply: number) => void;
}) {
  if (total < 2) return null;
  const x = (i: number) => (i / (total - 1)) * W;
  const y = (p: GraphPoint) => H / 2 - winChance(scoreToCp(p.score)) * (H / 2 - 2);
  const line = points.map((p, i) => `${x(i)},${y(p)}`).join(' ');
  const area = points.length ? `0,${H / 2} ${line} ${x(points.length - 1)},${H / 2}` : '';
  return (
    <svg
      className="evalgraph"
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      role="img"
      aria-label="Gráfico de avaliação da partida"
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        onSelect(Math.round(((e.clientX - r.left) / r.width) * (total - 1)));
      }}
    >
      <rect width={W} height={H} fill="#0d1220" />
      <line x1={0} x2={W} y1={H / 2} y2={H / 2} stroke="#5a6478" strokeWidth={0.5} />
      {area && <polygon points={area} fill="#e9edf3" />}
      {points.map((p, i) => (p.color ? <circle key={i} cx={x(i)} cy={y(p)} r={2.6} fill={p.color} /> : null))}
      <line x1={x(current)} x2={x(current)} y1={0} y2={H} stroke="#c0392b" strokeWidth={1.5} />
    </svg>
  );
}
