"use client";

import Link from "next/link";
import { usePoll } from "@/lib/usePoll";
import { day, pct, usd } from "@/lib/format";
import type { Scorecard } from "@/lib/trackrecord";

export function RecordView() {
  const { data, error } = usePoll<Scorecard>("/api/scorecard", 120_000);
  return (
    <div className="pt-6">
      <h1 className="display text-[52px] leading-none">Is it working?</h1>
      <p className="text-ink-2 text-[17px] mt-3 max-w-[64ch]">
        Every stock this instance has suggested is recorded the moment it first appears and measured from the next price anyone could
        actually have bought at. Each call is compared with the S&amp;P 500 over the same days. Nothing is backfilled or removed.
      </p>

      {error && <p className="mt-6 text-down">Couldn&apos;t load the track record: {error}</p>}
      {!data && !error && <div className="panel h-48 mt-8 animate-pulse" />}

      {data && (
        <>
          <section className="mt-8 grid gap-4 sm:grid-cols-3">
            <Stat label="Calls beating the S&P 500" value={data.hitRate != null ? `${Math.round(data.hitRate * 100)}%` : "—"} note={`${data.measured} of ${data.calls} calls measurable so far`} />
            <Stat label="Average edge per call" value={data.avgEdge != null ? pct(data.avgEdge) : "—"} note="Stock return minus S&P 500 return" />
            <Stat label="Median edge" value={data.medianEdge != null ? pct(data.medianEdge) : "—"} note={data.firstAt ? `Recording since ${day(data.firstAt)}` : "No calls recorded yet"} />
          </section>

          {data.measured < 30 && (
            <p className="mt-4 text-sm text-ink-2 max-w-[70ch]">
              With fewer than about 30 measured calls, these numbers can swing wildly by chance. Treat them as a running log, not proof.
            </p>
          )}

          {data.outcomes.length > 0 ? (
            <div className="panel mt-8 overflow-x-auto">
              <table className="w-full text-[15px] min-w-[640px]">
                <thead className="text-left text-sm text-ink-3">
                  <tr>
                    <th className="font-normal px-4 py-2.5">Stock</th>
                    <th className="font-normal">Call</th>
                    <th className="font-normal">Entry (next close)</th>
                    <th className="font-normal text-right">Stock</th>
                    <th className="font-normal text-right">S&amp;P 500</th>
                    <th className="font-normal text-right px-4">Edge</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {[...data.outcomes].reverse().map((o) => (
                    <tr key={`${o.ticker}-${o.since}`}>
                      <td className="px-4 py-3"><Link href={`/t/${o.ticker}`} className="font-semibold hover:underline underline-offset-4">{o.ticker}</Link></td>
                      <td className={o.direction === "bullish" ? "text-up" : "text-down"}>{o.direction === "bullish" ? "Buy signal" : "Sell signal"}</td>
                      <td className="text-ink-2">{o.entryDate} at {usd(o.entryPrice)}</td>
                      <td className="num text-right">{pct(o.ret)}</td>
                      <td className="num text-right text-ink-2">{pct(o.benchRet)}</td>
                      <td className={`num text-right px-4 font-semibold ${o.edge >= 0 ? "text-up" : "text-down"}`}>{pct(o.edge)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="panel mt-8 px-5 py-6 text-ink-2">
              No call has had a full trading session yet. Come back after the next market close.
            </p>
          )}
        </>
      )}
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="panel px-5 py-5">
      <div className="text-sm text-ink-3">{label}</div>
      <div className="num text-[36px] font-semibold mt-1">{value}</div>
      <div className="text-sm text-ink-3 mt-1">{note}</div>
    </div>
  );
}
