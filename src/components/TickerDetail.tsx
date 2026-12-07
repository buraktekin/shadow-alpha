"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { useMemo } from "react";
import { Flow, type FlowLink, type FlowNode } from "./Flow";
import { LineChart } from "./LineChart";
import { Conviction } from "./Conviction";
import { usePoll } from "@/lib/usePoll";
import { KIND_META, ago, compactUsd, day, pct, usd } from "@/lib/format";
import type { EvidenceKind, History, Quote, ScoredEvidence, Suggestion } from "@/lib/types";

interface OutcomeRes {
  outcome: { ret: number; benchRet: number; edge: number; entryDate: string; entryPrice: number; lastPrice: number; tradingDays: number } | null;
}

const short = (s: string, n = 24) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

function evidenceValue(e: ScoredEvidence) {
  if (e.valueUsd) return compactUsd(e.valueUsd);
  if (e.valueRange) return `${compactUsd(e.valueRange[0])}–${compactUsd(e.valueRange[1])}`;
  return "";
}

export function TickerDetail({
  ticker,
  company,
  suggestion,
  evidence,
}: {
  ticker: string;
  company: string;
  suggestion: Suggestion | null;
  evidence: ScoredEvidence[];
}) {
  const bearish = suggestion?.direction === "bearish";
  const quote = usePoll<{ quotes: Record<string, Quote | { error: string }> }>(`/api/quotes?symbols=${ticker}`, 30_000);
  const hist = usePoll<History>(`/api/history?symbol=${ticker}&range=3mo`, 0);
  const outcome = usePoll<OutcomeRes>(
    suggestion ? `/api/outcome?ticker=${ticker}&direction=${suggestion.direction}&since=${suggestion.firstActionableAt}` : null,
    60_000,
  );
  const q = quote.data?.quotes?.[ticker];
  const live = q && "price" in q ? q : null;

  const flow = useMemo(() => {
    if (!suggestion) return null;
    const ranked = [...evidence].filter((e) => Math.abs(e.points) > 0.05).sort((a, b) => Math.abs(b.points) - Math.abs(a.points));
    const shown = ranked.slice(0, 9);
    const rest = ranked.slice(9);
    const kinds = [...new Set(ranked.map((e) => e.kind))] as EvidenceKind[];
    const evNodes: FlowNode[] = shown.map((e) => ({
      id: e.id,
      label: short(e.actor),
      sub: [evidenceValue(e), day(e.actionableAt)].filter(Boolean).join(" · "),
      color: KIND_META[e.kind].hex,
      href: undefined,
    }));
    const links: FlowLink[] = shown.map((e) => ({ from: e.id, to: e.kind, value: Math.abs(e.points), color: KIND_META[e.kind].hex }));
    if (rest.length) {
      evNodes.push({ id: "rest", label: `${rest.length} smaller signals`, color: "#7b869c" });
      for (const k of kinds) {
        const v = rest.filter((e) => e.kind === k).reduce((s, e) => s + Math.abs(e.points), 0);
        if (v > 0) links.push({ from: "rest", to: k, value: v, color: "#7b869c" });
      }
    }
    const kindNodes: FlowNode[] = kinds.map((k) => ({ id: k, label: KIND_META[k].label, color: KIND_META[k].hex }));
    const dirColor = bearish ? "#c2362b" : "#14213d";
    for (const k of kinds) {
      const v = ranked.filter((e) => e.kind === k).reduce((s, e) => s + Math.abs(e.points), 0);
      links.push({ from: k, to: ticker, value: v, color: KIND_META[k].hex });
    }
    const total = ranked.reduce((s, e) => s + Math.abs(e.points), 0);
    const o = outcome.data?.outcome;
    const outLabel = o ? `${pct(o.ret)} since ${day(Date.parse(o.entryDate))}` : "Measuring…";
    const outSub = o ? `S&P 500 ${pct(o.benchRet)} · edge ${pct(o.edge)}` : "needs one full session";
    const good = o ? o.edge > 0 : null;
    const outColor = good == null ? "#7b869c" : good ? "#13804f" : "#c2362b";
    links.push({ from: ticker, to: "outcome", value: total, color: outColor });
    return {
      columns: [
        evNodes,
        kindNodes,
        [{ id: ticker, label: ticker, sub: `conviction ${suggestion.conviction}`, color: dirColor }],
        [{ id: "outcome", label: outLabel, sub: outSub, color: outColor }],
      ],
      links,
      rows: evNodes.length,
    };
  }, [suggestion, evidence, ticker, outcome.data, bearish]);

  const chartSeries = useMemo(() => {
    const bars = hist.data?.bars ?? [];
    const pts = bars.map((b) => ({ t: b.t, v: b.close }));
    if (live && pts.length && live.time > pts[pts.length - 1].t) pts.push({ t: live.time, v: live.price });
    return [{ name: ticker, color: "#14213d", points: pts }];
  }, [hist.data, live, ticker]);

  const chg = live?.previousClose ? live.price / live.previousClose - 1 : null;

  return (
    <div className="mt-4">
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <h1 className="display text-[64px] leading-none">{ticker}</h1>
          <p className="text-ink-2 text-lg mt-1">{company}</p>
        </div>
        <div className="text-right">
          {live ? (
            <>
              <motion.div key={live.price} initial={{ opacity: 0.4 }} animate={{ opacity: 1 }} className="num text-[34px] font-semibold leading-none">
                {usd(live.price)}
              </motion.div>
              <div className={`num text-sm mt-1 ${chg != null && chg < 0 ? "text-down" : "text-up"}`}>
                {chg != null ? `${pct(chg, 2)} today` : ""} <span className="text-ink-3">· {live.marketOpen ? "market open" : "market closed"} · {live.provider}</span>
              </div>
            </>
          ) : (
            <div className="text-sm text-ink-3">{quote.error ? `Price unavailable: ${quote.error}` : "Loading price…"}</div>
          )}
        </div>
      </header>

      {suggestion ? (
        <section className="mt-6 grid gap-4 md:grid-cols-[1fr_auto] items-start">
          <div>
            <p className={`text-sm font-medium ${bearish ? "text-down" : "text-up"}`}>{bearish ? "Money is leaving" : "Money is coming in"}</p>
            <ul className="mt-1 text-[17px] text-ink space-y-0.5">
              {suggestion.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </div>
          <div className="panel px-4 py-3">
            <div className="text-sm text-ink-3 mb-1">Conviction</div>
            <Conviction value={suggestion.conviction} bearish={bearish} wide />
          </div>
        </section>
      ) : (
        <p className="panel mt-6 px-5 py-4 text-ink-2">
          Not a suggestion right now: {evidence.length ? "the evidence below isn't strong enough on its own." : "no insider, congressional or activist money has pointed at this stock in the last 60 days."}
        </p>
      )}

      {flow && (
        <section aria-labelledby="path-h" className="panel mt-6 px-3 md:px-6 py-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 px-2">
            <h2 id="path-h" className="text-lg font-semibold">The path to this pick</h2>
            <p className="text-sm text-ink-3">Who acted → what kind of signal → the stock → what happened since it became public</p>
          </div>
          <Flow columns={flow.columns} links={flow.links} height={Math.max(300, flow.rows * 46)} sideMargin={175} ariaLabel={`Evidence flowing into ${ticker}`} />
        </section>
      )}

      <section aria-labelledby="chart-h" className="panel mt-6 px-5 py-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="chart-h" className="text-lg font-semibold">Price, with each signal marked</h2>
          <p className="text-sm text-ink-3">Dots show when each signal became public.</p>
        </div>
        <LineChart
          series={chartSeries}
          markers={evidence.map((e) => ({ t: e.actionableAt, color: KIND_META[e.kind].hex, label: `${e.title} (${day(e.actionableAt)})` }))}
          format={(v) => usd(v)}
          ariaLabel={`${ticker} price over three months`}
        />
        {hist.error && <p className="text-sm text-down">Price history unavailable: {hist.error}</p>}
      </section>

      <section aria-labelledby="ev-h" className="mt-8">
        <h2 id="ev-h" className="text-lg font-semibold mb-3">Every piece of evidence</h2>
        {evidence.length ? (
          <div className="panel overflow-x-auto">
            <table className="w-full text-[15px] min-w-[720px]">
              <thead className="text-left text-sm text-ink-3">
                <tr>
                  <th className="font-normal px-4 py-2.5">Public since</th>
                  <th className="font-normal">What happened</th>
                  <th className="font-normal text-right">Amount</th>
                  <th className="font-normal text-right" title="Signed points after size, role and recency">Weight</th>
                  <th className="font-normal px-4 text-right">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {[...evidence].sort((a, b) => b.actionableAt - a.actionableAt).map((e) => (
                  <tr key={e.id} className="align-top">
                    <td className="px-4 py-3 whitespace-nowrap text-ink-2">
                      {day(e.actionableAt)}
                      <div className="text-xs text-ink-3">{ago(e.actionableAt)}</div>
                    </td>
                    <td className="py-3 pr-4">
                      <span className="inline-block h-2 w-2 rounded-full mr-2 align-middle" style={{ background: KIND_META[e.kind].hex }} aria-hidden />
                      {e.title}
                      {(e.planned || e.amendment) && (
                        <span className="text-xs text-ink-3 ml-2">{e.planned ? "pre-planned 10b5-1" : "amendment"}</span>
                      )}
                    </td>
                    <td className="num text-right py-3 whitespace-nowrap">{evidenceValue(e)}</td>
                    <td className={`num text-right py-3 ${e.points < 0 ? "text-down" : "text-up"}`}>{e.points > 0 ? "+" : ""}{e.points.toFixed(1)}</td>
                    <td className="px-4 py-3 text-right">
                      <a href={e.url} target="_blank" rel="noreferrer" className="text-sm underline underline-offset-4 decoration-line hover:decoration-ink">
                        {e.sourceLabel}
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-ink-2">Nothing in the current window.</p>
        )}
      </section>

      {suggestion && !bearish && (
        <div className="mt-8">
          <Link href={`/paper?pick=${ticker}`} className="rounded-full bg-ink text-white px-5 py-2.5 font-medium hover:bg-ink-2 transition-colors">
            Add {ticker} to a $1,000 paper test
          </Link>
        </div>
      )}
    </div>
  );
}
