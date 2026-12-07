"use client";

import { animate, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";

/** Counts smoothly to a new value and briefly tints green/red to show which way it moved. */
export function AnimatedNumber({ value, format, className = "" }: { value: number; format: (n: number) => string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef(value);
  const reduce = useReducedMotion();
  const [dir, setDir] = useState<0 | 1 | -1>(0);
  useEffect(() => {
    const from = prev.current;
    prev.current = value;
    if (from === value) {
      if (ref.current) ref.current.textContent = format(value);
      return;
    }
    setDir(value > from ? 1 : -1);
    const t = setTimeout(() => setDir(0), 900);
    if (reduce) {
      if (ref.current) ref.current.textContent = format(value);
      return () => clearTimeout(t);
    }
    const ctl = animate(from, value, {
      duration: 0.9,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (n) => {
        if (ref.current) ref.current.textContent = format(n);
      },
    });
    return () => {
      ctl.stop();
      clearTimeout(t);
    };
  }, [value, format, reduce]);
  return (
    <span ref={ref} className={`num transition-colors duration-700 ${dir === 1 ? "text-up" : dir === -1 ? "text-down" : ""} ${className}`}>
      {format(value)}
    </span>
  );
}
