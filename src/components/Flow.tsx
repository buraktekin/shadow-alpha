"use client";

import { motion, useReducedMotion } from "motion/react";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState } from "react";

/**
 * A small Sankey renderer: money flows left → right through columns of nodes.
 * Ribbon thickness is proportional to signal strength. One reveal sweep on mount,
 * then particles drift along each ribbon (hidden when reduced motion is requested).
 */

export interface FlowNode {
  id: string;
  label: string;
  sub?: string;
  color: string;
  href?: string;
  /** Optional fixed value; otherwise max(in, out). */
  value?: number;
}
export interface FlowLink {
  from: string;
  to: string;
  value: number;
  color: string;
}

interface Props {
  columns: FlowNode[][];
  links: FlowLink[];
  height?: number;
  /** Space for labels on the outer sides. */
  sideMargin?: number;
  ariaLabel: string;
  nodeWidth?: number;
}

const W = 1000;

export function Flow({ columns, links, height = 420, sideMargin = 190, ariaLabel, nodeWidth = 10 }: Props) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const clipId = useId().replace(/:/g, "");
  const [hover, setHover] = useState<string | null>(null);

  const layout = useMemo(() => {
    const gap = 14;
    const pad = 18;
    const inSum = new Map<string, number>();
    const outSum = new Map<string, number>();
    for (const l of links) {
      outSum.set(l.from, (outSum.get(l.from) ?? 0) + l.value);
      inSum.set(l.to, (inSum.get(l.to) ?? 0) + l.value);
    }
    const val = (n: FlowNode) => n.value ?? Math.max(inSum.get(n.id) ?? 0, outSum.get(n.id) ?? 0, 0.0001);
    const usable = height - pad * 2;
    const k = Math.min(
      ...columns.map((col) => {
        const total = col.reduce((s, n) => s + val(n), 0);
        return (usable - gap * Math.max(0, col.length - 1)) / (total || 1);
      }),
    );
    const span = W - sideMargin * 2 - nodeWidth;
    const pos = new Map<string, { x: number; y: number; h: number; col: number; node: FlowNode }>();
    columns.forEach((col, ci) => {
      const x = sideMargin + (columns.length === 1 ? 0 : (span * ci) / (columns.length - 1));
      const heights = col.map((n) => Math.max(3, val(n) * k));
      const total = heights.reduce((s, h) => s + h, 0) + gap * Math.max(0, col.length - 1);
      let y = (height - total) / 2;
      col.forEach((n, i) => {
        pos.set(n.id, { x, y, h: heights[i], col: ci, node: n });
        y += heights[i] + gap;
      });
    });

    // Stack link ends inside their nodes, ordered by the other end's position (fewer crossings).
    const outOff = new Map<string, number>();
    const inOff = new Map<string, number>();
    const sorted = [...links].filter((l) => pos.has(l.from) && pos.has(l.to));
    const bands = sorted
      .sort((a, b) => pos.get(a.to)!.y - pos.get(b.to)!.y)
      .map((l) => ({ l, th: Math.max(1.5, l.value * k) }));
    const ys = new Map<FlowLink, { y0: number; y1: number }>();
    for (const b of bands) {
      const s = pos.get(b.l.from)!;
      const o = outOff.get(b.l.from) ?? 0;
      outOff.set(b.l.from, o + b.th);
      ys.set(b.l, { y0: s.y + o, y1: 0 });
    }
    for (const b of [...bands].sort((a, c) => pos.get(a.l.from)!.y - pos.get(c.l.from)!.y)) {
      const t = pos.get(b.l.to)!;
      const o = inOff.get(b.l.to) ?? 0;
      inOff.set(b.l.to, o + b.th);
      ys.get(b.l)!.y1 = t.y + o;
    }
    const paths = bands.map(({ l, th }) => {
      const s = pos.get(l.from)!;
      const t = pos.get(l.to)!;
      const { y0, y1 } = ys.get(l)!;
      const x0 = s.x + nodeWidth;
      const x1 = t.x;
      const xm = (x0 + x1) / 2;
      const d = `M${x0},${y0} C${xm},${y0} ${xm},${y1} ${x1},${y1} L${x1},${y1 + th} C${xm},${y1 + th} ${xm},${y0 + th} ${x0},${y0 + th} Z`;
      const mid = `M${x0},${y0 + th / 2} C${xm},${y0 + th / 2} ${xm},${y1 + th / 2} ${x1},${y1 + th / 2}`;
      return { l, th, d, mid };
    });
    return { pos, paths };
  }, [columns, links, height, sideMargin, nodeWidth]);

  const related = (l: FlowLink) => !hover || l.from === hover || l.to === hover;

  return (
    <div className="overflow-x-auto -mx-2 px-2">
    <svg viewBox={`0 0 ${W} ${height}`} className="w-full min-w-[720px] h-auto select-none" role="img" aria-label={ariaLabel}>
      <defs>
        <clipPath id={`sweep-${clipId}`}>
          <motion.rect
            x={0}
            y={0}
            height={height}
            initial={{ width: reduce ? W : 0 }}
            animate={{ width: W }}
            transition={{ duration: 1.6, ease: [0.22, 1, 0.36, 1] }}
          />
        </clipPath>
      </defs>

      <g clipPath={`url(#sweep-${clipId})`}>
        {layout.paths.map(({ l, d, mid, th }, i) => (
          <g key={`${l.from}-${l.to}-${i}`}>
            <path
              d={d}
              fill={l.color}
              style={{ opacity: related(l) ? 0.28 : 0.06, transition: "opacity 200ms" }}
            />
            {!reduce &&
              Array.from({ length: Math.min(5, Math.max(1, Math.round(th / 7))) }, (_, p) => (
                <circle key={p} r={Math.min(3, Math.max(1.6, th / 8))} fill={l.color} className="flow-particle" opacity={related(l) ? 0.9 : 0.15}>
                  <animateMotion dur={`${5 + (i % 4)}s`} begin={`${-(p * (5 + (i % 4))) / Math.max(1, Math.round(th / 7))}s`} repeatCount="indefinite" path={mid} />
                </circle>
              ))}
          </g>
        ))}
      </g>

      {[...layout.pos.values()].map(({ x, y, h, col, node }) => {
        const last = col === columns.length - 1;
        const first = col === 0;
        const tx = first ? x - 10 : x + nodeWidth + 10;
        const anchor = first ? "end" : "start";
        const clickable = !!node.href;
        return (
          <g
            key={node.id}
            onMouseEnter={() => setHover(node.id)}
            onMouseLeave={() => setHover(null)}
            onFocus={() => setHover(node.id)}
            onBlur={() => setHover(null)}
            onClick={() => node.href && router.push(node.href)}
            onKeyDown={(e) => {
              if (node.href && (e.key === "Enter" || e.key === " ")) router.push(node.href);
            }}
            tabIndex={clickable ? 0 : -1}
            role={clickable ? "link" : undefined}
            aria-label={clickable ? `${node.label}${node.sub ? `, ${node.sub}` : ""}` : undefined}
            style={{ cursor: clickable ? "pointer" : "default" }}
          >
            <rect x={x} y={y} width={nodeWidth} height={h} rx={3} fill={node.color} />
            <text
              x={tx}
              y={y + h / 2}
              textAnchor={anchor}
              dominantBaseline={node.sub ? "auto" : "middle"}
              dy={node.sub ? -2 : 0}
              className="fill-ink"
              style={{ fontSize: last ? 17 : 14, fontWeight: 600, paintOrder: "stroke", stroke: "var(--color-fog)", strokeWidth: first || last ? 0 : 4 }}
            >
              {node.label}
            </text>
            {node.sub && (
              <text
                x={tx}
                y={y + h / 2}
                dy={15}
                textAnchor={anchor}
                className="fill-ink-2"
                style={{ fontSize: 12.5, paintOrder: "stroke", stroke: "var(--color-fog)", strokeWidth: first || last ? 0 : 4 }}
              >
                {node.sub}
              </text>
            )}
          </g>
        );
      })}
    </svg>
    </div>
  );
}
