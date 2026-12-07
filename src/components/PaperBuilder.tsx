"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { SplitBar, splitColor } from "./SplitBar";
import { usePoll } from "@/lib/usePoll";
import { BENCHMARK, allocate, listPortfolios, makeHolding, savePortfolio, holdingValue, type Portfolio } from "@/lib/portfolio";
import { compactUsd, day, pct, usd } from "@/lib/format";
import type { Quote, SignalsPayload } from "@/lib/types";

const TOTAL = 1000;
type Mode = "equal" | "conviction" | "money" | "custom";
const MODES: { id: Mode; label: string; hint: string }[] = [
  { id: "equal", label: "Equal", hint: "Same amount in each pick" },
  { id: "conviction", label: "By conviction", hint: "More in stronger signals" },
  { id: "money", label: "By money in", hint: "Follow the dollars disclosed" },
  { id: "custom", label: "My own split", hint: "Type the amounts yourself" },
];

interface Candidate {
  ticker: string;
  company: string;
  conviction: number | null;
  dollarsIn: number;
  note: string;
}

export function PaperBuilder() {
  const router = useRouter();
  const params = useSearchParams();
  const { data, error } = usePoll<SignalsPayload>("/api/signals", 0);
  const [list, setList] = useState<"suggestions" | "money">("suggestions");
  const [picked, setPicked] = useState<string[] | null>(null);
  const [mode, setMode] = useState<Mode>("conviction");
  const [custom, setCustom] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [saved, setSaved] = useState<Portfolio[]>([]);
  useEffect(() => setSaved(listPortfolios()), []);

  const candidates = useMemo(() => {
    const map = new Map<string, Candidate>();
    if (!data) return { suggestions: [] as Candidate[], money: [] as Candidate[], all: map };
    const sug = data.suggestions
      .filter((s) => s.direction === "bullish")
      .map((s) => ({ ticker: s.ticker, company: s.company, conviction: s.conviction, dollarsIn: s.dollarsIn, note: s.reasons[0] ?? "" }));
    const money = data.mostBought.map((m) => ({
      ticker: m.ticker,
      company: m.company,
      conviction: data.suggestions.find((s) => s.ticker === m.ticker && s.direction === "bullish")?.conviction ?? null,
      dollarsIn: m.dollarsIn,
      note: `${compactUsd(m.dollarsIn)} disclosed by ${m.buyers} buyer${m.buyers > 1 ? "s" : ""}`,
    }));
    for (const c of [...money, ...sug]) map.set(c.ticker, c);
    return { suggestions: sug, money, all: map };
  }, [data]);

  // Default selection: an explicit ?pick=, else the top five suggestions.
  useEffect(() => {
    if (!data || picked) return;
    const want = params.get("pick")?.toUpperCase();
    const top = candidates.suggestions.slice(0, 5).map((c) => c.ticker);
    setPicked(want && candidates.all.has(want) ? [want, ...top.filter((t) => t !== want)].slice(0, 5) : top);
  }, [data, picked, params, candidates]);

  const sel = (picked ?? []).filter((t) => candidates.all.has(t));
  const amounts = useMemo(() => {
    if (mode === "custom") return sel.map((t) => Math.max(0, Number(custom[t] ?? "") || 0));
    const w = sel.map((t) => {
      const c = candidates.all.get(t)!;
      if (mode === "conviction") return c.conviction ?? 20;
      if (mode === "money") return Math.max(1, c.dollarsIn);
      return 1;
    });
    return allocate(TOTAL, w);
  }, [sel, mode, custom, candidates]);
  const used = amounts.reduce((s, a) => s + a, 0);
  const remaining = Math.round((TOTAL - used) * 100) / 100;
  const valid = sel.length > 0 && Math.abs(remaining) < 0.005 && amounts.every((a) => a > 0);

  function toggle(t: string) {
    setPicked((p) => {
      const cur = p ?? [];
      return cur.includes(t) ? cur.filter((x) => x !== t) : cur.length >= 10 ? cur : [...cur, t];
    });
  }

  async function start() {
    setBusy(true);
    setFailure(null);
    try {
      const res = await fetch(`/api/quotes?symbols=${[...sel, BENCHMARK].join(",")}`, { cache: "no-store" });
      const body = (await res.json()) as { quotes: Record<string, Quote | { error: string }> };
      const missing = [...sel, BENCHMARK].filter((t) => !body.quotes?.[t] || "error" in body.quotes[t]);
      if (missing.length) throw new Error(`No live price for ${missing.join(", ")}. Remove ${missing.length > 1 ? "them" : "it"} or try again in a minute.`);
      const q = (t: string) => body.quotes[t] as Quote;
      const now = Date.now();
      const p: Portfolio = {
        v: 1,
        id: now.toString(36) + Math.random().toString(36).slice(2, 6),
        name: `${sel.slice(0, 3).join(", ")}${sel.length > 3 ? ` +${sel.length - 3}` : ""} · ${day(now)}`,
        createdAt: now,
        total: TOTAL,
        basis: `${list === "suggestions" ? "Suggestions" : "Most money in"}, ${MODES.find((m) => m.id === mode)!.label.toLowerCase()}`,
        holdings: sel.map((t, i) => makeHolding(t, candidates.all.get(t)!.company, amounts[i], q(t))),
        benchmark: makeHolding(BENCHMARK, "S&P 500 (SPY)", TOTAL, q(BENCHMARK)),
      };
      if (!savePortfolio(p)) throw new Error("Your browser blocked local storage, so the test can't be saved.");
      router.push(`/paper/${p.id}`);
    } catch (err) {
      setFailure(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  const shown = list === "suggestions" ? candidates.suggestions : candidates.money;

  return (
    <div className="pt-6">
      <h1 className="display text-[52px] leading-none">Split $1,000. Watch what happens.</h1>
      <p className="text-ink-2 text-[17px] mt-3 max-w-[62ch]">
        Pick stocks from today&apos;s signals, choose how to divide the money, and we lock in the live price of each. From then on the test
        tracks real prices against the same $1,000 put into the S&amp;P 500 at the same moment.
      </p>

      {error && <p className="mt-6 text-down">Couldn&apos;t load signals: {error}</p>}

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_380px] items-start">
        <section aria-labelledby="pick-h">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <h2 id="pick-h" className="text-lg font-semibold">1. Choose up to 10 stocks</h2>
            <div className="inline-flex rounded-full border border-line bg-paper p-1 text-sm" role="tablist">
              {(["suggestions", "money"] as const).map((k) => (
                <button
                  key={k}
                  role="tab"
                  aria-selected={list === k}
                  onClick={() => setList(k)}
                  className={`rounded-full px-3.5 py-1.5 transition-colors ${list === k ? "bg-ink text-white" : "text-ink-2 hover:text-ink"}`}
                >
                  {k === "suggestions" ? "Top suggestions" : "Most money in"}
                </button>
              ))}
            </div>
          </div>
          {!data ? (
            <div className="panel h-64 animate-pulse" />
          ) : shown.length === 0 ? (
            <p className="panel px-5 py-6 text-ink-2">Nothing here yet. Suggestions appear as soon as insiders, Congress or activists put money in.</p>
          ) : (
            <ul className="panel divide-y divide-line">
              {shown.map((c) => {
                const on = sel.includes(c.ticker);
                const idx = sel.indexOf(c.ticker);
                return (
                  <li key={c.ticker}>
                    <label className="flex items-center gap-4 px-4 py-3 cursor-pointer hover:bg-fog/60">
                      <input type="checkbox" checked={on} onChange={() => toggle(c.ticker)} className="h-4 w-4 accent-[#14213d]" />
                      <span className="h-3 w-3 rounded-sm shrink-0" style={{ background: on ? splitColor(idx) : "transparent" }} aria-hidden />
                      <span className="w-16 font-semibold">{c.ticker}</span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm text-ink-2 truncate">{c.company}</span>
                        <span className="block text-sm text-ink-3 truncate">{c.note}</span>
                      </span>
                      {c.conviction != null && <span className="num text-sm text-ink-2">conviction {c.conviction}</span>}
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="split-h" className="lg:sticky lg:top-6 panel p-5 space-y-5">
          <h2 id="split-h" className="text-lg font-semibold">2. Divide the money</h2>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="How to divide">
            {MODES.map((m) => (
              <button
                key={m.id}
                role="radio"
                aria-checked={mode === m.id}
                onClick={() => {
                  if (m.id === "custom" && mode !== "custom") setCustom(Object.fromEntries(sel.map((t, i) => [t, amounts[i].toFixed(2)])));
                  setMode(m.id);
                }}
                className={`text-left rounded-lg border px-3 py-2 transition-colors ${mode === m.id ? "border-ink bg-ink text-white" : "border-line hover:border-ink-3"}`}
              >
                <span className="block text-sm font-medium">{m.label}</span>
                <span className={`block text-xs ${mode === m.id ? "text-white/70" : "text-ink-3"}`}>{m.hint}</span>
              </button>
            ))}
          </div>

          <SplitBar parts={sel.map((t, i) => ({ key: t, label: t, amount: amounts[i] ?? 0 }))} total={TOTAL} />

          <ul className="space-y-1.5">
            {sel.map((t, i) => (
              <li key={t} className="flex items-center gap-3 text-[15px]">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ background: splitColor(i) }} aria-hidden />
                <span className="font-medium w-14">{t}</span>
                {mode === "custom" ? (
                  <label className="ml-auto flex items-center gap-1">
                    <span className="text-ink-3">$</span>
                    <input
                      inputMode="decimal"
                      aria-label={`Amount for ${t}`}
                      value={custom[t] ?? ""}
                      onChange={(e) => setCustom((c) => ({ ...c, [t]: e.target.value.replace(/[^\d.]/g, "") }))}
                      className="num w-24 rounded-md border border-line px-2 py-1 text-right"
                    />
                  </label>
                ) : (
                  <span className="num ml-auto">{usd(amounts[i] ?? 0)}</span>
                )}
              </li>
            ))}
          </ul>

          {mode === "custom" && sel.length > 0 && Math.abs(remaining) >= 0.005 && (
            <p className={`text-sm ${remaining < 0 ? "text-down" : "text-ink-2"}`}>
              {remaining > 0 ? `${usd(remaining)} left to place` : `${usd(-remaining)} over the $1,000`}
            </p>
          )}

          <button
            onClick={start}
            disabled={!valid || busy}
            className="w-full rounded-full bg-ink text-white py-3 font-medium hover:bg-ink-2 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {busy ? "Locking prices…" : "Lock prices and start tracking"}
          </button>
          {failure && <p className="text-sm text-down">{failure}</p>}
          <p className="text-xs text-ink-3">
            Uses fractional shares at the live price. If the market is closed, the last traded price is used and marked as such. The
            test is saved in this browser; you can share it as a link.
          </p>
        </section>
      </div>

      <SavedTests saved={saved} />
    </div>
  );
}

function SavedTests({ saved }: { saved: Portfolio[] }) {
  const symbols = [...new Set(saved.flatMap((p) => [...p.holdings.map((h) => h.ticker), p.benchmark.ticker]))];
  const { data } = usePoll<{ quotes: Record<string, Quote | { error: string }> }>(symbols.length ? `/api/quotes?symbols=${symbols.join(",")}` : null, 60_000);
  if (!saved.length) return null;
  const price = (t: string) => {
    const q = data?.quotes?.[t];
    return q && "price" in q ? q.price : null;
  };
  return (
    <section aria-labelledby="saved-h" className="mt-14">
      <h2 id="saved-h" className="text-lg font-semibold mb-3">Your running tests</h2>
      <ul className="panel divide-y divide-line">
        {saved.map((p) => {
          const vals = p.holdings.map((h) => (price(h.ticker) == null ? null : holdingValue(h, price(h.ticker)!)));
          const value = vals.every((v) => v != null) ? (vals as number[]).reduce((s, v) => s + v, 0) : null;
          const bp = price(p.benchmark.ticker);
          const bench = bp == null ? null : holdingValue(p.benchmark, bp);
          return (
            <li key={p.id}>
              <Link href={`/paper/${p.id}`} className="flex flex-wrap items-center gap-x-6 gap-y-1 px-4 py-3.5 hover:bg-fog/60">
                <span className="font-medium flex-1 min-w-[12rem]">{p.name}</span>
                <span className="text-sm text-ink-3">{p.basis}</span>
                <span className="num font-semibold w-28 text-right">{value != null ? usd(value) : "…"}</span>
                <span className={`num text-sm w-36 text-right ${value != null && bench != null && value >= bench ? "text-up" : "text-down"}`}>
                  {value != null && bench != null ? `${pct(value / p.total - 1)} vs S&P ${pct(bench / p.total - 1)}` : ""}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
