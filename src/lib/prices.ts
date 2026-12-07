import { config } from "./config";
import { fetchJson, fetchText, mapLimited } from "./http";
import type { DailyBar, History, Quote, Split } from "./types";

/**
 * Prices come from Yahoo Finance's public chart endpoint (no key; US quotes are usually
 * real-time, some venues up to 15 min delayed). Fallbacks: Finnhub for live quotes
 * (FINNHUB_API_KEY) and Stooq for daily history. Every response says which provider it used.
 */

interface YahooChart {
  chart: {
    result:
      | {
          meta: {
            symbol: string;
            currency?: string;
            regularMarketPrice?: number;
            chartPreviousClose?: number;
            previousClose?: number;
            regularMarketTime?: number;
            gmtoffset?: number;
            currentTradingPeriod?: { regular?: { start: number; end: number } };
          };
          timestamp?: number[];
          indicators?: { quote?: { close?: (number | null)[] }[] };
          events?: { splits?: Record<string, { date: number; numerator: number; denominator: number }> };
        }[]
      | null;
    error: { description?: string } | null;
  };
}

const YAHOO = (sym: string, q: string) =>
  `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?${q}`;
const UA = { "User-Agent": "Mozilla/5.0 (compatible; shadow-alpha/0.1)" };

const quoteCache = new Map<string, { at: number; q: Quote }>();
const histCache = new Map<string, { at: number; h: History & { gmtoffset: number } }>();
const QUOTE_TTL = 20_000;
const HIST_TTL = 30 * 60_000;

function parseYahoo(body: YahooChart) {
  const r = body.chart.result?.[0];
  if (!r) throw new Error(body.chart.error?.description ?? "no chart result");
  return r;
}

export async function getQuote(symbol: string): Promise<Quote> {
  const hit = quoteCache.get(symbol);
  if (hit && Date.now() - hit.at < QUOTE_TTL) return hit.q;
  let q: Quote;
  try {
    const r = parseYahoo(await fetchJson<YahooChart>(YAHOO(symbol, "range=1d&interval=5m&includePrePost=false"), { headers: UA, timeoutMs: 8000 }));
    const m = r.meta;
    if (!m.regularMarketPrice) throw new Error("no price");
    const period = m.currentTradingPeriod?.regular;
    const now = Date.now() / 1000;
    q = {
      symbol,
      price: m.regularMarketPrice,
      previousClose: m.previousClose ?? m.chartPreviousClose ?? null,
      currency: m.currency ?? "USD",
      time: (m.regularMarketTime ?? now) * 1000,
      marketOpen: !!period && now >= period.start && now < period.end,
      provider: "Yahoo Finance",
    };
  } catch (err) {
    if (!config.finnhubApiKey) throw err;
    const f = await fetchJson<{ c: number; pc: number; t: number }>(
      `https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(symbol.replace("-", "."))}&token=${encodeURIComponent(config.finnhubApiKey)}`,
    );
    if (!f.c) throw err;
    q = { symbol, price: f.c, previousClose: f.pc || null, currency: "USD", time: f.t * 1000, marketOpen: Date.now() - f.t * 1000 < 5 * 60_000, provider: "Finnhub" };
  }
  quoteCache.set(symbol, { at: Date.now(), q });
  return q;
}

export async function getQuotes(symbols: string[]): Promise<Record<string, Quote | { error: string }>> {
  const uniq = [...new Set(symbols)].slice(0, 40);
  const res = await mapLimited(uniq, 6, 30, getQuote);
  const out: Record<string, Quote | { error: string }> = {};
  res.forEach((r, i) => {
    out[uniq[i]] = r.status === "fulfilled" ? r.value : { error: String((r.reason as Error)?.message ?? r.reason).slice(0, 100) };
  });
  return out;
}

export async function getHistory(symbol: string, range: "3mo" | "6mo" | "1y" | "2y" = "6mo"): Promise<History & { gmtoffset: number }> {
  const key = `${symbol}:${range}`;
  const hit = histCache.get(key);
  if (hit && Date.now() - hit.at < HIST_TTL) return hit.h;
  let h: History & { gmtoffset: number };
  try {
    const r = parseYahoo(await fetchJson<YahooChart>(YAHOO(symbol, `range=${range}&interval=1d&events=split`), { headers: UA, timeoutMs: 10_000 }));
    const off = r.meta.gmtoffset ?? -18_000;
    const closes = r.indicators?.quote?.[0]?.close ?? [];
    const bars: DailyBar[] = [];
    (r.timestamp ?? []).forEach((ts, i) => {
      const c = closes[i];
      if (c == null || !Number.isFinite(c)) return;
      bars.push({ t: ts * 1000, date: new Date((ts + off) * 1000).toISOString().slice(0, 10), close: c });
    });
    const splits: Split[] = Object.values(r.events?.splits ?? {}).map((s) => ({ t: s.date * 1000, ratio: s.numerator / s.denominator }));
    h = { symbol, bars: dedupeByDate(bars), splits, provider: "Yahoo Finance", gmtoffset: off };
  } catch (err) {
    h = { ...(await stooqHistory(symbol).catch(() => { throw err; })), gmtoffset: -18_000 };
  }
  histCache.set(key, { at: Date.now(), h });
  return h;
}

function dedupeByDate(bars: DailyBar[]): DailyBar[] {
  const m = new Map<string, DailyBar>();
  for (const b of bars) m.set(b.date, b); // the last bar of a date wins (intraday duplicate)
  return [...m.values()].sort((a, b) => a.t - b.t);
}

async function stooqHistory(symbol: string): Promise<History> {
  const csv = await fetchText(`https://stooq.com/q/d/l/?s=${symbol.toLowerCase()}.us&i=d`, { headers: UA });
  const bars: DailyBar[] = csv
    .trim()
    .split("\n")
    .slice(1)
    .map((line) => line.split(","))
    .filter((c) => c.length >= 5 && Number(c[4]) > 0)
    .map((c) => ({ date: c[0], t: Date.parse(`${c[0]}T21:00:00Z`), close: Number(c[4]) }))
    .slice(-260);
  if (!bars.length) throw new Error("stooq: no data");
  return { symbol, bars, splits: [], provider: "Stooq" };
}

export { entryBar, splitFactorSince } from "./market";

export function resetPriceCachesForTests() {
  quoteCache.clear();
  histCache.clear();
}
