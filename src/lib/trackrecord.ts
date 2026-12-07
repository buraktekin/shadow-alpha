import { mapLimited } from "./http";
import { entryBar, getHistory, getQuote, splitFactorSince } from "./prices";
import { loadStore } from "./store";
import type { Direction } from "./types";

export const BENCHMARK = "SPY";

export interface Outcome {
  ticker: string;
  direction: Direction;
  since: number;
  entryDate: string;
  entryPrice: number;
  lastPrice: number;
  /** Stock return since the first possible fill, split-adjusted. */
  ret: number;
  benchRet: number;
  /** ret − benchRet for bullish; benchRet − ret for bearish (positive = the call was right). */
  edge: number;
  tradingDays: number;
}

/** How a call made at `since` has done, versus SPY over the exact same window. */
export async function outcome(ticker: string, direction: Direction, since: number): Promise<Outcome | null> {
  const [h, bh, q, bq] = await Promise.all([
    getHistory(ticker, "1y"),
    getHistory(BENCHMARK, "1y"),
    getQuote(ticker).catch(() => null),
    getQuote(BENCHMARK).catch(() => null),
  ]);
  const e = entryBar(h, since);
  const be = entryBar(bh, since);
  if (!e || !be) return null; // not a full session since the signal yet
  const last = q?.price ?? h.bars.at(-1)!.close;
  const blast = bq?.price ?? bh.bars.at(-1)!.close;
  // Yahoo's daily closes are split-adjusted, live prices are not; reconcile via split events.
  const ret = (last * splitFactorSince(h.splits, e.t)) / e.close - 1;
  const benchRet = (blast * splitFactorSince(bh.splits, be.t)) / be.close - 1;
  const edge = direction === "bullish" ? ret - benchRet : benchRet - ret;
  return {
    ticker,
    direction,
    since,
    entryDate: e.date,
    entryPrice: e.close,
    lastPrice: last,
    ret,
    benchRet,
    edge,
    tradingDays: h.bars.filter((b) => b.t >= e.t).length,
  };
}

export interface Scorecard {
  calls: number;
  measured: number;
  hitRate: number | null;
  avgEdge: number | null;
  medianEdge: number | null;
  firstAt: number | null;
  outcomes: Outcome[];
}

/**
 * The platform's own forward test: every suggestion as it was first published by this
 * instance, measured from the next possible fill. No backfilled or cherry-picked calls.
 */
export async function scorecard(): Promise<Scorecard> {
  const store = await loadStore();
  const snaps = [...store.snapshots].sort((a, b) => a.publishedAt - b.publishedAt);
  const res = await mapLimited(snaps.slice(-80), 4, 20, (s) => outcome(s.ticker, s.direction, s.publishedAt));
  const outcomes = res.flatMap((r) => (r.status === "fulfilled" && r.value ? [r.value] : []));
  const edges = outcomes.map((o) => o.edge).sort((a, b) => a - b);
  return {
    calls: snaps.length,
    measured: outcomes.length,
    hitRate: edges.length ? edges.filter((e) => e > 0).length / edges.length : null,
    avgEdge: edges.length ? edges.reduce((s, e) => s + e, 0) / edges.length : null,
    medianEdge: edges.length ? edges[Math.floor(edges.length / 2)] : null,
    firstAt: snaps[0]?.publishedAt ?? null,
    outcomes,
  };
}
