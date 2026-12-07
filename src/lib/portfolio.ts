"use client";

import { splitFactorSince } from "./market";
import type { DailyBar, Quote, Split } from "./types";

/**
 * Paper portfolios live in the browser (localStorage) and can be shared as a link.
 * Entry prices are locked from a live quote at creation; nothing is ever re-priced.
 */

export interface Holding {
  ticker: string;
  company: string;
  amount: number;
  entryPrice: number;
  entryTime: number;
  shares: number;
  provider: string;
  marketOpenAtEntry: boolean;
}

export interface Portfolio {
  v: 1;
  id: string;
  name: string;
  createdAt: number;
  total: number;
  basis: string;
  holdings: Holding[];
  benchmark: Holding;
}

const KEY = "shadow-alpha:portfolios";
export const BENCHMARK = "SPY";

export function listPortfolios(): Portfolio[] {
  try {
    const raw = localStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as Portfolio[]) : [];
    return list.filter((p) => p && p.v === 1).sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export function getPortfolio(id: string): Portfolio | null {
  return listPortfolios().find((p) => p.id === id) ?? null;
}

export function savePortfolio(p: Portfolio): boolean {
  try {
    const rest = listPortfolios().filter((x) => x.id !== p.id);
    localStorage.setItem(KEY, JSON.stringify([p, ...rest]));
    return true;
  } catch {
    return false;
  }
}

export function deletePortfolio(id: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify(listPortfolios().filter((p) => p.id !== id)));
  } catch {
    /* storage unavailable */
  }
}

export function encodeShare(p: Portfolio): string {
  const json = JSON.stringify(p);
  return btoa(unescape(encodeURIComponent(json))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeShare(s: string): Portfolio | null {
  try {
    const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
    const p = JSON.parse(decodeURIComponent(escape(atob(b64)))) as Portfolio;
    return p.v === 1 && Array.isArray(p.holdings) ? p : null;
  } catch {
    return null;
  }
}

/** Split `total` dollars by weights, rounded to cents, summing exactly to `total`. */
export function allocate(total: number, weights: number[]): number[] {
  const sum = weights.reduce((s, w) => s + Math.max(0, w), 0);
  if (sum <= 0) return weights.map(() => 0);
  const cents = Math.round(total * 100);
  const raw = weights.map((w) => (Math.max(0, w) / sum) * cents);
  const floored = raw.map(Math.floor);
  let left = cents - floored.reduce((s, c) => s + c, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) {
    if (left <= 0) break;
    floored[i]++;
    left--;
  }
  return floored.map((c) => c / 100);
}

export function makeHolding(ticker: string, company: string, amount: number, q: Quote): Holding {
  return {
    ticker,
    company,
    amount,
    entryPrice: q.price,
    entryTime: q.time,
    shares: amount / q.price, // fractional shares: every cent is invested
    provider: q.provider,
    marketOpenAtEntry: q.marketOpen,
  };
}

/** Current dollar value of a holding at `price`, corrected for any split since entry. */
export function holdingValue(h: Holding, price: number, splits: Split[] = []): number {
  return h.shares * splitFactorSince(splits, h.entryTime) * price;
}

/**
 * Daily value of the portfolio since creation from split-adjusted daily closes,
 * starting at exactly `total` at the moment it was created and ending at live prices.
 */
export function valueSeries(
  holdings: Holding[],
  createdAt: number,
  start: number,
  history: Record<string, { bars: DailyBar[]; splits: Split[] } | undefined>,
  live: Record<string, number | undefined>,
  liveAt: number,
): { t: number; v: number }[] {
  const CLOSE = 6.5 * 3600_000; // daily bars are stamped at the open; value them at the close
  const dates = new Set<string>();
  for (const h of holdings) for (const b of history[h.ticker]?.bars ?? []) if (b.t + CLOSE > createdAt) dates.add(b.date);
  const out: { t: number; v: number }[] = [{ t: createdAt, v: start }];
  for (const d of [...dates].sort()) {
    let v = 0;
    let t = 0;
    let ok = true;
    for (const h of holdings) {
      const hist = history[h.ticker];
      const bar = hist?.bars.find((b) => b.date === d) ?? [...(hist?.bars ?? [])].reverse().find((b) => b.date < d);
      if (!bar || !hist) {
        ok = false;
        break;
      }
      v += holdingValue(h, bar.close, hist.splits);
      t = Math.max(t, bar.t + CLOSE);
    }
    if (ok && t < liveAt) out.push({ t, v });
  }
  const liveVal = holdings.reduce((s, h) => (s == null || live[h.ticker] == null ? null : s + holdingValue(h, live[h.ticker]!, history[h.ticker]?.splits)), 0 as number | null);
  if (liveVal != null && liveAt > createdAt) out.push({ t: liveAt, v: liveVal });
  return out;
}
