"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { AnimatedNumber } from "./AnimatedNumber";
import { LineChart } from "./LineChart";
import { splitColor } from "./SplitBar";
import { usePoll } from "@/lib/usePoll";
import { decodeShare, deletePortfolio, encodeShare, getPortfolio, holdingValue, savePortfolio, valueSeries, type Portfolio } from "@/lib/portfolio";
import { ago, pct, usd } from "@/lib/format";
import type { History, Quote } from "@/lib/types";

const fmtUsd = (n: number) => usd(n);

export function PaperTracker({ id }: { id: string }) {
  const router = useRouter();
  const [p, setP] = useState<Portfolio | null | undefined>(undefined);
  const [shared, setShared] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (id === "view") {
      const fromHash = decodeShare(window.location.hash.slice(1));
      setShared(true);
      setP(fromHash);
    } else setP(getPortfolio(id));
  }, [id]);

  const symbols = p ? [...p.holdings.map((h) => h.ticker), p.benchmark.ticker] : [];
  const quotes = usePoll<{ at: number; quotes: Record<string, Quote | { error: string }> }>(p ? `/api/quotes?symbols=${symbols.join(",")}` : null, 30_000);
  const [hist, setHist] = useState<Record<string, History>>({});
  useEffect(() => {
    if (!p) return;
    let alive = true;
    const age = Date.now() - p.createdAt;
    const range = age < 80 * 86_400_000 ? "3mo" : age < 170 * 86_400_000 ? "6mo" : age < 360 * 86_400_000 ? "1y" : "2y";
    const load = () =>
      Promise.all(
        symbols.map((s) =>
          fetch(`/api/history?symbol=${s}&range=${range}`)
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
        ),
      ).then((res) => {
        if (!alive) return;
        const m: Record<string, History> = {};
        res.forEach((h, i) => h && !h.error && (m[symbols[i]] = h));
        setHist(m);
      });
    load();
    const t = setInterval(load, 15 * 60_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p?.id]);

  const live = useMemo(() => {
    const m: Record<string, number | undefined> = {};
    for (const [k, q] of Object.entries(quotes.data?.quotes ?? {})) if ("price" in q) m[k] = q.price;
    return m;
  }, [quotes.data]);
  const marketOpen = Object.values(quotes.data?.quotes ?? {}).some((q) => "marketOpen" in q && q.marketOpen);

  const view = useMemo(() => {
    if (!p) return null;
    const at = quotes.data?.at ?? Date.now();
    const rows = p.holdings.map((h) => {
      const price = live[h.ticker];
      const value = price == null ? null : holdingValue(h, price, hist[h.ticker]?.splits);
      return { h, price, value, ret: value == null ? null : value / h.amount - 1 };
    });
    const complete = rows.every((r) => r.value != null);
    const value = complete ? rows.reduce((s, r) => s + r.value!, 0) : null;
    const bp = live[p.benchmark.ticker];
    const bench = bp == null ? null : holdingValue(p.benchmark, bp, hist[p.benchmark.ticker]?.splits);
    const series = valueSeries(p.holdings, p.createdAt, p.total, hist, live, at);
    const benchSeries = valueSeries([p.benchmark], p.createdAt, p.total, hist, live, at);
    return { rows, value, bench, series, benchSeries, at };
  }, [p, live, hist, quotes.data]);

  if (p === undefined) return <div className="panel h-72 mt-8 animate-pulse" />;
  if (p === null)
    return (
      <div className="pt-10 max-w-xl">
        <h1 className="display text-[40px]">This test isn&apos;t in this browser</h1>
        <p className="text-ink-2 mt-3">
          Paper tests are saved in the browser that created them. Open it there, or ask for its share link.
        </p>
        <Link href="/paper" className="inline-block mt-6 rounded-full bg-ink text-white px-5 py-2.5">Start a new test</Link>
      </div>
    );

  const v = view!;
  const days = Math.max(0, Math.floor((v.at - p.createdAt) / 86_400_000));
  const edge = v.value != null && v.bench != null ? (v.value - v.bench) / p.total : null;
  const sorted = [...v.rows].sort((a, b) => (b.ret ?? -9) - (a.ret ?? -9));

  async function share() {
    const url = `${location.origin}/paper/view#${encodeShare(p!)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      prompt("Copy this link", url);
    }
  }

  return (
    <div className="pt-6">
      <Link href="/paper" className="text-sm text-ink-2 hover:text-ink">All paper tests</Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-6">
        <div>
          <h1 className="text-xl font-semibold">{p.name}</h1>
          <p className="text-sm text-ink-3">
            Started {new Date(p.createdAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })} · {p.basis}
            {shared && " · shared copy"}
          </p>
        </div>
        <div className="flex gap-2 text-sm">
          <button onClick={share} className="rounded-full border border-line bg-paper px-4 py-2 hover:border-ink-3">{copied ? "Link copied" : "Copy share link"}</button>
          {shared ? (
            <button onClick={() => { savePortfolio(p); router.push(`/paper/${p.id}`); }} className="rounded-full border border-line bg-paper px-4 py-2 hover:border-ink-3">Save to my tests</button>
          ) : (
            <button
              onClick={() => {
                if (confirm("Delete this paper test? This can't be undone.")) {
                  deletePortfolio(p.id);
                  router.push("/paper");
                }
              }}
              className="rounded-full border border-line bg-paper px-4 py-2 text-down hover:border-down"
            >
              Delete test
            </button>
          )}
        </div>
      </div>

      <section className="mt-6 grid gap-4 md:grid-cols-3">
        <div className="panel px-5 py-5 md:col-span-2">
          <div className="text-sm text-ink-3">Your $1,000 is now worth</div>
          <div className="display text-[64px] leading-none mt-1">{v.value != null ? <AnimatedNumber value={v.value} format={fmtUsd} /> : "…"}</div>
          {v.value != null && (
            <div className={`num mt-2 ${v.value >= p.total ? "text-up" : "text-down"}`}>
              {v.value >= p.total ? "+" : "−"}{usd(Math.abs(v.value - p.total))} ({pct(v.value / p.total - 1, 2)})
            </div>
          )}
        </div>
        <div className="panel px-5 py-5">
          <div className="text-sm text-ink-3">Same $1,000 in the S&amp;P 500</div>
          <div className="num text-[30px] font-semibold mt-1">{v.bench != null ? <AnimatedNumber value={v.bench} format={fmtUsd} /> : "…"}</div>
          {edge != null && (
            <p className={`mt-3 text-[15px] font-medium ${edge >= 0 ? "text-up" : "text-down"}`}>
              {Math.abs(edge * p.total) < 0.005
                ? "Level with the market"
                : `${edge > 0 ? "Ahead of" : "Behind"} the market by ${usd(Math.abs(edge * p.total))}`}
            </p>
          )}
        </div>
      </section>

      <p className="mt-3 text-sm text-ink-3">
        {marketOpen ? "Market open · prices refresh every 30 seconds" : "Market closed · showing last traded prices"}
        {quotes.at ? ` · updated ${ago(quotes.at)}` : ""}
        {quotes.error ? ` · price update failed: ${quotes.error}` : ""}
        {days < 5 && " · a few days of returns is mostly noise; judge after a few weeks"}
      </p>

      <section aria-labelledby="chart-h" className="panel mt-6 px-5 py-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="chart-h" className="text-lg font-semibold">Value since you started</h2>
          <div className="flex gap-4 text-sm">
            <span className="flex items-center gap-2"><span className="h-0.5 w-5 bg-ink" aria-hidden />Your picks</span>
            <span className="flex items-center gap-2"><span className="h-0.5 w-5 border-t-2 border-dashed border-ink-3" aria-hidden />S&amp;P 500</span>
          </div>
        </div>
        {v.series.length > 1 ? (
          <LineChart
            series={[
              { name: "Picks", color: "#14213d", points: v.series },
              { name: "S&P", color: "#7b869c", points: v.benchSeries, dashed: true },
            ]}
            baseline={p.total}
            format={fmtUsd}
            ariaLabel="Portfolio value against the S&P 500 since the start"
          />
        ) : (
          <p className="py-10 text-center text-ink-3">The line starts drawing as soon as prices move after your start.</p>
        )}
      </section>

      <section aria-labelledby="hold-h" className="mt-8">
        <h2 id="hold-h" className="text-lg font-semibold mb-3">Where the money is</h2>
        <div className="panel overflow-x-auto">
          <table className="w-full text-[15px] min-w-[640px]">
            <thead className="text-left text-sm text-ink-3">
              <tr>
                <th className="font-normal px-4 py-2.5">Stock</th>
                <th className="font-normal text-right">Put in</th>
                <th className="font-normal text-right">Bought at</th>
                <th className="font-normal text-right">Now</th>
                <th className="font-normal text-right w-48">Return</th>
                <th className="font-normal text-right px-4">Worth</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {sorted.map(({ h, price, value, ret }) => {
                const i = p.holdings.indexOf(h);
                const w = ret == null ? 0 : Math.min(1, Math.abs(ret) / 0.2);
                return (
                  <tr key={h.ticker}>
                    <td className="px-4 py-3">
                      <span className="inline-block h-2.5 w-2.5 rounded-sm mr-2" style={{ background: splitColor(i) }} aria-hidden />
                      <Link href={`/t/${h.ticker}`} className="font-semibold hover:underline underline-offset-4">{h.ticker}</Link>
                      <span className="text-sm text-ink-3 ml-2">{h.company}</span>
                    </td>
                    <td className="num text-right">{usd(h.amount)}</td>
                    <td className="num text-right text-ink-2" title={h.marketOpenAtEntry ? `Live price from ${h.provider}` : `Market was closed: last traded price from ${h.provider}`}>
                      {usd(h.entryPrice)}{!h.marketOpenAtEntry && <span className="text-ink-3">*</span>}
                    </td>
                    <td className="num text-right">{price != null ? usd(price) : "…"}</td>
                    <td className="py-3">
                      <div className="flex items-center justify-end gap-2">
                        <div className="w-20 h-1.5 bg-line rounded-full overflow-hidden flex justify-end">
                          <motion.div
                            className={ret != null && ret < 0 ? "bg-down" : "bg-up"}
                            initial={false}
                            animate={{ width: `${w * 100}%` }}
                            transition={{ type: "spring", stiffness: 120, damping: 20 }}
                          />
                        </div>
                        <span className={`num w-16 text-right ${ret != null && ret < 0 ? "text-down" : "text-up"}`}>{ret != null ? pct(ret, 2) : ""}</span>
                      </div>
                    </td>
                    <td className="num text-right px-4 font-medium">{value != null ? usd(value) : "…"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {p.holdings.some((h) => !h.marketOpenAtEntry) && <p className="text-xs text-ink-3 mt-2">* The market was closed at the start, so the last traded price was locked in.</p>}
      </section>
    </div>
  );
}
