"use client";

import { AnimatePresence, motion } from "motion/react";

const PALETTE = ["#14213d", "#0e8c7e", "#c7840a", "#6a4fd6", "#4f79b5", "#2f5d50", "#9a5b13", "#4a3a9e", "#36557f", "#7b869c"];
export const splitColor = (i: number) => PALETTE[i % PALETTE.length];

/** The $1,000 as one bar that re-divides itself as picks and weights change. */
export function SplitBar({ parts, total }: { parts: { key: string; label: string; amount: number }[]; total: number }) {
  const used = parts.reduce((s, p) => s + p.amount, 0);
  return (
    <div>
      <div className="flex h-14 w-full overflow-hidden rounded-xl bg-line" role="img" aria-label={parts.map((p) => `${p.label} $${p.amount.toFixed(2)}`).join(", ")}>
        <AnimatePresence initial={false}>
          {parts.map((p, i) =>
            p.amount > 0 ? (
              <motion.div
                key={p.key}
                layout
                initial={{ flexGrow: 0, opacity: 0 }}
                animate={{ flexGrow: p.amount, opacity: 1 }}
                exit={{ flexGrow: 0, opacity: 0 }}
                transition={{ type: "spring", stiffness: 170, damping: 24 }}
                className="relative flex basis-0 items-center justify-center overflow-hidden border-r-2 border-paper last:border-r-0"
                style={{ background: splitColor(i) }}
              >
                <span className="truncate px-1 text-[13px] font-semibold text-white">{p.label}</span>
              </motion.div>
            ) : null,
          )}
        </AnimatePresence>
        {used < total - 0.005 && <motion.div layout className="basis-0" style={{ flexGrow: total - used }} />}
      </div>
    </div>
  );
}
