import Link from "next/link";
import { getSignals } from "@/lib/collector";
import { Flow, type FlowLink, type FlowNode } from "@/components/Flow";
import { Conviction } from "@/components/Conviction";
import { SourceStatus } from "@/components/SourceStatus";
import { KIND_META, ago, compactUsd, day } from "@/lib/format";
import type { EvidenceKind, Suggestion } from "@/lib/types";

export const dynamic = "force-dynamic";

const FLOW_KINDS: EvidenceKind[] = ["insider_buy", "congress_buy", "activist_stake", "news_positive"];

function flowFor(top: Suggestion[]) {
  const links: FlowLink[] = [];
  for (const s of top) {
    for (const k of FLOW_KINDS) {
      const v = s.byKind[k] ?? 0;
      if (v > 0) links.push({ from: k, to: s.ticker, value: v, color: KIND_META[k].hex });
    }
  }
  const used = FLOW_KINDS.filter((k) => links.some((l) => l.from === k));
  const sources: FlowNode[] = used.map((k) => ({
    id: k,
    label: KIND_META[k].label,
    sub: `${top.filter((s) => (s.byKind[k] ?? 0) > 0).length} stocks`,
    color: KIND_META[k].hex,
  }));
  const tickers: FlowNode[] = top.map((s) => ({
    id: s.ticker,
    label: s.ticker,
    sub: `conviction ${s.conviction}`,
    color: "#14213d",
    href: `/t/${s.ticker}`,
  }));
  return { columns: [sources, tickers], links };
}

export default async function Home() {
  const data = await getSignals();
  const bullish = data.suggestions.filter((s) => s.direction === "bullish");
  const bearish = data.suggestions.filter((s) => s.direction === "bearish");
  const top = bullish.slice(0, 8);
  const flow = flowFor(top);

  return (
    <>
      <section className="pt-8 pb-4 grid gap-6 md:grid-cols-[1.1fr_1fr] md:items-end">
        <div>
          <h1 className="display text-[46px] md:text-[64px] text-ink max-w-[14ch]">Follow the money that moves first.</h1>
        </div>
        <div className="space-y-4 md:pb-2">
          <p className="text-ink-2 text-[17px] leading-relaxed max-w-[52ch]">
            Executives buying their own stock, members of Congress trading, activists taking stakes. Every pick here traces back to a public
            filing you can open, and you can paper-test the picks with $1,000.
          </p>
          <p className="text-sm text-ink-3">
            Updated {ago(data.generatedAt)} from {data.evidenceCount.toLocaleString()} filings and headlines over the last {data.windowDays} days.
          </p>
        </div>
      </section>

      <div className="mb-3">
        <SourceStatus sources={data.sources} />
      </div>

      {top.length ? (
        <section aria-labelledby="map-h" className="panel px-3 md:px-6 py-5 mt-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 px-2">
            <h2 id="map-h" className="text-lg font-semibold">Where the money is flowing</h2>
            <p className="text-sm text-ink-3">Ribbon width is signal strength. Select a stock to see its full path.</p>
          </div>
          <Flow columns={flow.columns} links={flow.links} height={Math.max(360, top.length * 62)} ariaLabel="Money flowing from insiders, Congress, activists and news into the top stocks" />
        </section>
      ) : (
        <EmptyState />
      )}

      {bullish.length > 0 && (
        <section aria-labelledby="paths-h" className="mt-12">
          <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
            <h2 id="paths-h" className="display text-[34px]">Strongest paths right now</h2>
            <Link href="/paper" className="rounded-full bg-ink text-white px-5 py-2.5 text-[15px] font-medium hover:bg-ink-2 transition-colors">
              Paper-test these with $1,000
            </Link>
          </div>
          <ol className="panel divide-y divide-line">
            {bullish.slice(0, 15).map((s, i) => (
              <SuggestionRow key={s.ticker} s={s} rank={i + 1} />
            ))}
          </ol>
        </section>
      )}

      <div className="mt-12 grid gap-8 md:grid-cols-2">
        <section aria-labelledby="in-h">
          <h2 id="in-h" className="text-lg font-semibold mb-1">Most money in</h2>
          <p className="text-sm text-ink-3 mb-3">Dollars disclosed by insiders and Congress buying, last {data.windowDays} days.</p>
          {data.mostBought.length ? (
            <table className="panel w-full text-[15px] overflow-hidden">
              <tbody className="divide-y divide-line">
                {data.mostBought.slice(0, 8).map((m) => (
                  <tr key={m.ticker}>
                    <td className="py-2.5 pl-4">
                      <Link href={`/t/${m.ticker}`} className="font-semibold hover:underline underline-offset-4">{m.ticker}</Link>
                      <span className="text-ink-3 ml-2 text-sm">{m.company}</span>
                    </td>
                    <td className="num text-right text-ink-2 text-sm">{m.buyers} buyer{m.buyers > 1 ? "s" : ""}</td>
                    <td className="num text-right font-semibold py-2.5 pr-4 w-24">{compactUsd(m.dollarsIn)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-ink-2 text-sm">No purchases disclosed yet in this window.</p>
          )}
        </section>

        <section aria-labelledby="out-h">
          <h2 id="out-h" className="text-lg font-semibold mb-1">Money going out</h2>
          <p className="text-sm text-ink-3 mb-3">Discretionary insider sales and congressional sales. Planned 10b5-1 sales barely count.</p>
          {bearish.length ? (
            <ul className="panel divide-y divide-line">
              {bearish.slice(0, 6).map((s) => (
                <li key={s.ticker} className="flex items-center gap-4 px-4 py-3">
                  <Link href={`/t/${s.ticker}`} className="font-semibold w-16 hover:underline underline-offset-4">{s.ticker}</Link>
                  <span className="text-sm text-ink-2 flex-1">{s.reasons[0]}</span>
                  <Conviction value={s.conviction} bearish />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-ink-2 text-sm">No strong selling signals right now.</p>
          )}
        </section>
      </div>

      <section className="mt-16 rounded-[var(--radius-panel)] bg-ink text-white px-6 md:px-10 py-10 grid gap-6 md:grid-cols-[1fr_auto] md:items-center">
        <div>
          <h2 className="display text-[38px] leading-tight">Don&apos;t trust the picks. Test them.</h2>
          <p className="text-white/75 mt-2 max-w-[56ch]">
            Split an imaginary $1,000 across today&apos;s suggestions, lock in real prices, and watch it against the S&amp;P 500 over the
            following days.
          </p>
        </div>
        <Link href="/paper" className="justify-self-start rounded-full bg-white text-ink px-6 py-3 font-medium hover:bg-fog transition-colors">
          Start a paper test
        </Link>
      </section>
    </>
  );
}

function SuggestionRow({ s, rank }: { s: Suggestion; rank: number }) {
  const kinds = Object.entries(s.byKind).filter(([, v]) => (v ?? 0) > 0) as [EvidenceKind, number][];
  return (
    <li>
      <Link href={`/t/${s.ticker}`} className="grid grid-cols-[2rem_1fr] md:grid-cols-[2rem_9rem_1fr_auto] gap-x-4 gap-y-2 px-4 py-4 hover:bg-fog/60 transition-colors">
        <span className="num text-ink-3 pt-0.5">{rank}</span>
        <div>
          <div className="text-[19px] font-semibold leading-tight">{s.ticker}</div>
          <div className="text-sm text-ink-3 truncate">{s.company}</div>
        </div>
        <div className="col-start-2 md:col-start-3 space-y-1.5">
          <ul className="text-[15px] text-ink-2 space-y-0.5">
            {s.reasons.slice(0, 2).map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-1.5">
            {kinds.map(([k]) => (
              <span key={k} className="text-xs rounded-full px-2 py-0.5 text-white" style={{ background: KIND_META[k].hex }}>
                {KIND_META[k].short}
              </span>
            ))}
            <span className="text-xs text-ink-3 px-1 py-0.5">first public {day(s.firstActionableAt)}</span>
          </div>
        </div>
        <div className="col-start-2 md:col-start-4 md:text-right space-y-1">
          <Conviction value={s.conviction} />
          {s.dollarsIn > 0 && <div className="num text-sm text-ink-2">{compactUsd(s.dollarsIn)} in</div>}
        </div>
      </Link>
    </li>
  );
}

function EmptyState() {
  return (
    <section className="panel px-6 py-10 mt-4 max-w-2xl">
      <h2 className="text-lg font-semibold">No suggestions yet</h2>
      <p className="text-ink-2 mt-2">
        A stock only appears once real money points at it: an insider purchase, a congressional trade or an activist stake. If this is a
        fresh install, the first SEC pull covers only the last few hours of filings.
      </p>
      <ul className="list-disc pl-5 mt-3 text-ink-2 space-y-1">
        <li>Set SEC_USER_AGENT to your name and email, or SEC will refuse requests.</li>
        <li>Run <code className="text-ink">npm run backfill -- --days 14</code> to load two weeks of insider filings.</li>
        <li>Add FMP_API_KEY to include House and Senate trades.</li>
      </ul>
    </section>
  );
}
