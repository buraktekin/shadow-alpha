"use client";

import { useMemo, useState } from "react";

export interface Series {
  name: string;
  color: string;
  points: { t: number; v: number }[];
  dashed?: boolean;
}
export interface Marker {
  t: number;
  color: string;
  label: string;
}

const W = 1000;

/** Minimal SVG line chart with a hover readout. Markers sit on the first series. */
export function LineChart({
  series,
  markers = [],
  height = 260,
  format,
  ariaLabel,
  baseline,
}: {
  series: Series[];
  markers?: Marker[];
  height?: number;
  format: (v: number) => string;
  ariaLabel: string;
  baseline?: number;
}) {
  const [hoverX, setHoverX] = useState<number | null>(null);
  const pad = { l: 8, r: 70, t: 14, b: 26 };
  const g = useMemo(() => {
    const all = series.flatMap((s) => s.points);
    if (all.length < 2) return null;
    const t0 = Math.min(...all.map((p) => p.t));
    const t1 = Math.max(...all.map((p) => p.t));
    let v0 = Math.min(...all.map((p) => p.v), baseline ?? Infinity);
    let v1 = Math.max(...all.map((p) => p.v), baseline ?? -Infinity);
    const m = (v1 - v0) * 0.08 || 1;
    v0 -= m;
    v1 += m;
    const x = (t: number) => pad.l + ((t - t0) / (t1 - t0 || 1)) * (W - pad.l - pad.r);
    const y = (v: number) => pad.t + (1 - (v - v0) / (v1 - v0)) * (height - pad.t - pad.b);
    const ticks = [v0 + m, (v0 + v1) / 2, v1 - m];
    return { t0, t1, x, y, ticks };
  }, [series, height, baseline, pad.l, pad.r, pad.t, pad.b]);

  if (!g) return <div className="h-40 grid place-items-center text-sm text-ink-3">Not enough price history yet.</div>;

  const nearest = (s: Series, t: number) => s.points.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a));
  const hoverT = hoverX == null ? null : g.t0 + ((hoverX - pad.l) / (W - pad.l - pad.r)) * (g.t1 - g.t0);

  return (
    <svg
      viewBox={`0 0 ${W} ${height}`}
      className="w-full h-auto touch-none"
      role="img"
      aria-label={ariaLabel}
      onPointerMove={(e) => {
        const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
        setHoverX(Math.min(W - pad.r, Math.max(pad.l, ((e.clientX - r.left) / r.width) * W)));
      }}
      onPointerLeave={() => setHoverX(null)}
    >
      {g.ticks.map((v) => (
        <g key={v}>
          <line x1={pad.l} x2={W - pad.r} y1={g.y(v)} y2={g.y(v)} stroke="var(--color-line)" />
          <text x={W - pad.r + 8} y={g.y(v)} dominantBaseline="middle" className="fill-ink-3 num" style={{ fontSize: 12 }}>
            {format(v)}
          </text>
        </g>
      ))}
      {baseline != null && <line x1={pad.l} x2={W - pad.r} y1={g.y(baseline)} y2={g.y(baseline)} stroke="var(--color-ink-3)" strokeDasharray="3 4" />}
      {[g.t0, g.t1].map((t, i) => (
        <text key={t} x={g.x(t)} y={height - 6} textAnchor={i ? "end" : "start"} className="fill-ink-3" style={{ fontSize: 12 }}>
          {new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
        </text>
      ))}
      {series.map((s) => (
        <path
          key={s.name}
          d={s.points.map((p, i) => `${i ? "L" : "M"}${g.x(p.t).toFixed(1)},${g.y(p.v).toFixed(1)}`).join(" ")}
          fill="none"
          stroke={s.color}
          strokeWidth={s.dashed ? 1.6 : 2.2}
          strokeDasharray={s.dashed ? "5 5" : undefined}
          strokeLinejoin="round"
        />
      ))}
      {series[0] &&
        markers.map((m, i) => {
          const p = nearest(series[0], m.t);
          return (
            <g key={i}>
              <circle cx={g.x(m.t)} cy={g.y(p.v)} r={5.5} fill={m.color} stroke="white" strokeWidth={2}>
                <title>{m.label}</title>
              </circle>
            </g>
          );
        })}
      {hoverT != null && hoverX != null && (
        <g pointerEvents="none">
          <line x1={hoverX} x2={hoverX} y1={pad.t} y2={height - pad.b} stroke="var(--color-ink-3)" />
          {series.map((s, i) => {
            const p = nearest(s, hoverT);
            return (
              <g key={s.name}>
                <circle cx={g.x(p.t)} cy={g.y(p.v)} r={4} fill={s.color} />
                <text
                  x={hoverX + (hoverX > W / 2 ? -10 : 10)}
                  y={pad.t + 14 + i * 18}
                  textAnchor={hoverX > W / 2 ? "end" : "start"}
                  className="num"
                  style={{ fontSize: 13, fontWeight: 600, fill: s.color, paintOrder: "stroke", stroke: "white", strokeWidth: 4 }}
                >
                  {s.name} {format(p.v)}
                </text>
              </g>
            );
          })}
          <text x={hoverX + (hoverX > W / 2 ? -10 : 10)} y={pad.t + 14 + series.length * 18} textAnchor={hoverX > W / 2 ? "end" : "start"} className="fill-ink-3" style={{ fontSize: 12, paintOrder: "stroke", stroke: "white", strokeWidth: 4 }}>
            {new Date(nearest(series[0], hoverT).t).toLocaleDateString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
          </text>
        </g>
      )}
    </svg>
  );
}
