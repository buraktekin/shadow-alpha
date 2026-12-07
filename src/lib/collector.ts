import { config } from "./config";
import { errMsg } from "./http";
import { buildSuggestions, mostBought } from "./scoring";
import { collectActivists } from "./sources/activist";
import { collectCongress } from "./sources/congress";
import { collectForm4 } from "./sources/form4";
import { collectNews } from "./sources/news";
import { getTickerMaster } from "./sources/sec";
import { loadStore, prune, saveStore, type StoreData } from "./store";
import type { Evidence, SignalsPayload, SourceHealth } from "./types";

let running: Promise<void> | null = null;

function setHealth(store: StoreData, h: SourceHealth) {
  store.sources[h.id] = { ...store.sources[h.id], ...h };
}

/** Pull every source once. Each source fails independently; nothing is invented on failure. */
export async function refresh(): Promise<void> {
  const store = await loadStore();
  const now = Date.now();
  const add = (list: Evidence[]) => {
    for (const ev of list) store.evidence[ev.id] = ev;
  };

  if (!config.secUserAgent && !config.fixtures) {
    setHealth(store, {
      id: "sec-tickers",
      label: "SEC setup",
      ok: false,
      enabled: true,
      lastRunAt: now,
      error: "SEC_USER_AGENT is not set. SEC blocks requests without a name and contact email.",
    });
  }

  try {
    const m = await getTickerMaster();
    setHealth(store, { id: "sec-tickers", label: "SEC ticker list", ok: true, enabled: true, lastRunAt: now, itemCount: m.byTicker.size });
  } catch (err) {
    setHealth(store, { id: "sec-tickers", label: "SEC ticker list", ok: false, enabled: true, lastRunAt: now, error: errMsg(err) });
  }

  await Promise.all([
    (async () => {
      try {
        const r = await collectForm4(store.seenFilings);
        add(r.evidence);
        for (const acc of r.parsed) store.seenFilings[acc] = now;
        setHealth(store, {
          id: "sec-form4",
          label: "Insider trades (SEC Form 4)",
          ok: r.failed === 0 || r.parsed.length > 0,
          enabled: true,
          lastRunAt: now,
          itemCount: Object.values(store.evidence).filter((e) => e.kind.startsWith("insider")).length,
          note: `${r.parsed.length} new filings parsed${r.failed ? `, ${r.failed} failed (will retry)` : ""}`,
        });
      } catch (err) {
        setHealth(store, { id: "sec-form4", label: "Insider trades (SEC Form 4)", ok: false, enabled: true, lastRunAt: now, error: errMsg(err) });
      }
    })(),
    (async () => {
      try {
        const r = await collectActivists(store.seenFilings);
        add(r.evidence);
        for (const acc of r.parsed) store.seenFilings[acc] = now;
        setHealth(store, {
          id: "sec-13d",
          label: "Activist stakes (SEC 13D)",
          ok: true,
          enabled: true,
          lastRunAt: now,
          itemCount: Object.values(store.evidence).filter((e) => e.kind === "activist_stake").length,
        });
      } catch (err) {
        setHealth(store, { id: "sec-13d", label: "Activist stakes (SEC 13D)", ok: false, enabled: true, lastRunAt: now, error: errMsg(err) });
      }
    })(),
    (async () => {
      const enabled = !!config.fmpApiKey || config.fixtures;
      if (!enabled) {
        setHealth(store, {
          id: "congress",
          label: "Congress trades (STOCK Act)",
          ok: false,
          enabled: false,
          note: "Add FMP_API_KEY to enable House and Senate trades.",
        });
        return;
      }
      try {
        const ev = await collectCongress();
        add(ev);
        setHealth(store, { id: "congress", label: "Congress trades (STOCK Act)", ok: true, enabled: true, lastRunAt: now, itemCount: ev.length });
      } catch (err) {
        setHealth(store, { id: "congress", label: "Congress trades (STOCK Act)", ok: false, enabled: true, lastRunAt: now, error: errMsg(err) });
      }
    })(),
    (async () => {
      try {
        const r = await collectNews();
        add(r.evidence);
        for (const h of r.health) setHealth(store, h);
        const okCount = r.health.filter((h) => h.ok).length;
        setHealth(store, { id: "news", label: "News catalysts", ok: okCount > 0, enabled: true, lastRunAt: now, note: `${okCount}/${r.health.length} feeds reachable` });
      } catch (err) {
        setHealth(store, { id: "news", label: "News catalysts", ok: false, enabled: true, lastRunAt: now, error: errMsg(err) });
      }
    })(),
  ]);

  prune(store, now);
  recordSnapshots(store, now);
  store.lastRefreshAt = now;
  await saveStore(store);
}

/** First time a ticker shows up as a suggestion, freeze it for the forward test. */
function recordSnapshots(store: StoreData, now: number) {
  const suggestions = buildSuggestions(Object.values(store.evidence), now);
  const recent = new Set(
    store.snapshots.filter((s) => now - s.publishedAt < 30 * 86_400_000).map((s) => `${s.ticker}:${s.direction}`),
  );
  for (const s of suggestions) {
    const key = `${s.ticker}:${s.direction}`;
    if (recent.has(key)) continue;
    store.snapshots.push({ ticker: s.ticker, direction: s.direction, conviction: s.conviction, publishedAt: now });
    recent.add(key);
  }
}

/** Serve cached data immediately; refresh in the background when stale. */
export async function ensureFresh(): Promise<StoreData> {
  const store = await loadStore();
  const stale = Date.now() - store.lastRefreshAt > config.refreshMinutes * 60_000;
  if (stale && !running) {
    running = refresh()
      .catch((err) => console.error("[refresh]", errMsg(err)))
      .finally(() => {
        running = null;
      });
  }
  // Nothing to show yet: wait for the first run (bounded) instead of showing an empty page.
  if (store.lastRefreshAt === 0 && running) {
    await Promise.race([running, new Promise((r) => setTimeout(r, 45_000))]);
  }
  return loadStore();
}

export async function getSignals(): Promise<SignalsPayload> {
  const store = await ensureFresh();
  const evidence = Object.values(store.evidence);
  const now = Date.now();
  return {
    generatedAt: store.lastRefreshAt || now,
    fixtures: config.fixtures,
    suggestions: buildSuggestions(evidence, now),
    mostBought: mostBought(evidence),
    sources: Object.values(store.sources).filter((s) => !s.id.startsWith("news:")),
    evidenceCount: evidence.length,
    windowDays: config.windowDays,
  };
}

export async function getNewsHealth(): Promise<SourceHealth[]> {
  const store = await loadStore();
  return Object.values(store.sources).filter((s) => s.id.startsWith("news:"));
}

export function isRefreshing() {
  return !!running;
}
