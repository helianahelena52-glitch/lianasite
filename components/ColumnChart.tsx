'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { niceMax, type Bucket } from '@/lib/progress';

/**
 * Colunas de uma série (artigos lidos por período), com linha de meta opcional.
 * Cada coluna tem dica ao passar o mouse e no foco do teclado; a tabela traz os mesmos valores.
 */
export default function ColumnChart({ title, data, goal, highlight, unit = 'artigos' }: {
  title: string;
  data: Bucket[];
  goal?: number;
  /** Índice destacado (ex.: hoje) — recebe o valor escrito no topo. */
  highlight?: number;
  unit?: string;
}) {
  const id = useId();
  const [tip, setTip] = useState<number | null>(null);
  // Desenha na largura real (escala 1:1), para o texto do eixo ficar sempre com 12px.
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(560);
  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);
  const H = 220, L = 34, R = goal ? 52 : 8, T = 18, B = 34;
  const FS = 12;
  const max = niceMax(Math.max(goal ?? 0, ...data.map((d) => d.count), 1));
  const band = (W - L - R) / data.length;
  const bw = Math.min(24, band * 0.6);
  const y = (v: number) => T + (H - T - B) * (1 - v / max);
  const ticks = [0, max / 2, max];
  const r = 4;
  const colPath = (x: number, v: number) => {
    const top = y(v), base = y(0), h = base - top;
    if (h <= 0) return '';
    const rr = Math.min(r, h, bw / 2);
    return `M${x},${base}V${top + rr}Q${x},${top} ${x + rr},${top}H${x + bw - rr}Q${x + bw},${top} ${x + bw},${top + rr}V${base}Z`;
  };
  return (
    <figure className="m-0">
      <figcaption className="mb-2 text-sm font-semibold">{title}</figcaption>
      <div className="relative" ref={box}>
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block max-w-full" role="img" aria-labelledby={`${id}-d`}>
          <desc id={`${id}-d`}>{title}: {data.map((d) => `${d.label}, ${d.count}`).join('; ')}{goal ? `. Meta: ${goal} por dia.` : ''}</desc>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1} />
              <text x={L - 6} y={y(t) + 4} textAnchor="end" fontSize={FS} fill="var(--mut)">{t}</text>
            </g>
          ))}
          {goal ? (
            <g>
              <line x1={L} x2={W - R} y1={y(goal)} y2={y(goal)} stroke="var(--mut)" strokeWidth={1.5} strokeDasharray="5 4" />
              <text x={W - R + 6} y={y(goal) + 4} textAnchor="start" fontSize={FS} fill="var(--mut)">meta {goal}</text>
            </g>
          ) : null}
          {data.map((d, i) => {
            const x = L + band * i + (band - bw) / 2;
            const on = tip === i;
            return (
              <g key={d.start}>
                <path d={colPath(x, d.count)} fill="var(--chart)" opacity={tip == null || on ? 1 : 0.55} />
                {i === highlight && d.count > 0 && (
                  <text x={x + bw / 2} y={y(d.count) - 5} textAnchor="middle" fontSize={FS} fontWeight={600} fill="var(--ink)">{d.count}</text>
                )}
                {(band >= 40 || i % 2 === (data.length - 1) % 2) && <text x={x + bw / 2} y={H - B + 18} textAnchor="middle" fontSize={FS} fill={i === highlight ? 'var(--ink)' : 'var(--mut)'} fontWeight={i === highlight ? 600 : 400}>
                  {d.label.split(' ')[0] === 'sem.' ? d.label.slice(8) : d.label.split(' ')[0]}
                </text>}
                {/* Área de toque maior que a coluna (a faixa inteira). */}
                <rect
                  x={L + band * i}
                  y={T}
                  width={band}
                  height={H - T - B + 4}
                  fill="transparent"
                  tabIndex={0}
                  role="img"
                  aria-label={`${d.label}: ${d.count} ${unit}`}
                  onPointerEnter={() => setTip(i)}
                  onPointerLeave={() => setTip(null)}
                  onFocus={() => setTip(i)}
                  onBlur={() => setTip(null)}
                  style={{ outline: 'none' }}
                />
              </g>
            );
          })}
          <line x1={L} x2={W - R} y1={y(0)} y2={y(0)} stroke="var(--mut)" strokeWidth={1} />
          {tip != null && <rect x={L + band * tip + 1} y={T} width={band - 2} height={H - T - B + 4} fill="none" stroke="var(--ref)" strokeWidth={1.5} rx={4} pointerEvents="none" />}
        </svg>
        {tip != null && (
          <div
            role="tooltip"
            className="pointer-events-none absolute -translate-x-1/2 rounded-lg border border-line bg-paper px-2.5 py-1.5 text-xs shadow-md"
            style={{ left: `${((L + band * tip + band / 2) / W) * 100}%`, top: 0 }}
          >
            <b className="block text-sm">{data[tip].count} {unit}</b>
            <span className="text-mut">{data[tip].label}</span>
          </div>
        )}
      </div>
      <details className="mt-1 text-sm">
        <summary className="cursor-pointer text-mut">Ver em tabela</summary>
        <table className="mt-1 w-full max-w-sm border-collapse text-left">
          <thead><tr><th className="border-b border-line py-1 font-semibold">Período</th><th className="border-b border-line py-1 text-right font-semibold">{unit}</th></tr></thead>
          <tbody>{data.map((d) => <tr key={d.start}><td className="border-b border-line py-1">{d.label}</td><td className="border-b border-line py-1 text-right tabular-nums">{d.count}</td></tr>)}</tbody>
        </table>
      </details>
    </figure>
  );
}
