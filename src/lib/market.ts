// Pure market math, safe to use in the browser.
import type { DailyBar, Split } from "./types";

/**
 * The first close an outsider could actually have traded at after `t`.
 * If the information became public after 16:00 exchange time, the earliest fill is the
 * NEXT session's close; otherwise the same session's close. No look-ahead.
 */
export function entryBar(h: { bars: DailyBar[]; gmtoffset: number }, t: number): DailyBar | null {
  const local = new Date(t + h.gmtoffset * 1000);
  const date = local.toISOString().slice(0, 10);
  const afterClose = local.getUTCHours() >= 16;
  return h.bars.find((b) => (afterClose ? b.date > date : b.date >= date)) ?? null;
}

/** Shares held after splits that happened after `since` (e.g. 4-for-1 → shares × 4). */
export function splitFactorSince(splits: Split[], since: number): number {
  return splits.filter((s) => s.t > since).reduce((f, s) => f * s.ratio, 1);
}

