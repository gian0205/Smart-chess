import type { ReactElement } from 'react';
import { CLASS_INFO } from '../lib/review';
import type { Classification } from '../lib/review';

/** Desenhos para as classificações que não são sinais de anotação (!!, !, !?, ?!, ?, ??). */
const PICTOS: Partial<Record<Classification, ReactElement>> = {
  livro: (
    <path
      d="M4 6.5c2.5-1.2 5-1.2 8 .6 3-1.8 5.5-1.8 8-.6v11c-2.5-1.2-5-1.2-8 .6-3-1.8-5.5-1.8-8-.6zM12 7.1v11"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
  ),
  melhor: <path d="M12 4l2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z" fill="currentColor" />,
  otimo: (
    <path
      d="M5 11h3v8H5zM9.5 18.5V11l3.2-5.2c.9-1 2.3-.3 2.1 1L14 10.5h4.2c1 0 1.7.9 1.5 1.9l-1.2 5c-.2.8-.9 1.4-1.7 1.4z"
      fill="currentColor"
    />
  ),
  bom: <path d="M6 12.5l4 4 8-9" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />,
  perdido: <path d="M7.5 7.5l9 9M16.5 7.5l-9 9" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />,
};

/** Ícone redondo da classificação de um lance. `size` em rem. */
export default function ClassIcon({ c, size = 1.4 }: { c: Classification; size?: number }) {
  const info = CLASS_INFO[c];
  const picto = PICTOS[c];
  return (
    <span
      className="class-icon"
      role="img"
      aria-label={info.label}
      title={info.label}
      style={{ background: info.color, width: `${size}rem`, height: `${size}rem`, fontSize: `${size * 0.5}rem` }}
    >
      {picto ? (
        <svg viewBox="0 0 24 24" width="72%" height="72%" aria-hidden="true">
          {picto}
        </svg>
      ) : (
        info.symbol
      )}
    </span>
  );
}
