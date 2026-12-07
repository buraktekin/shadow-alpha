import type { SourceHealth } from "@/lib/types";
import { ago } from "@/lib/format";

/** Honest source status: what's live, what's broken, what's switched off and why. */
export function SourceStatus({ sources }: { sources: SourceHealth[] }) {
  const order = ["sec-form4", "congress", "sec-13d", "news", "sec-tickers"];
  const list = [...sources].sort((a, b) => order.indexOf(String(a.id)) - order.indexOf(String(b.id)));
  return (
    <ul className="flex flex-wrap gap-2 text-[13px]">
      {list.map((s) => {
        const state = !s.enabled ? "off" : s.ok ? "ok" : "down";
        const dot = state === "ok" ? "bg-up" : state === "off" ? "bg-ink-3" : "bg-down";
        const detail = s.error ?? s.note ?? (s.lastRunAt ? `checked ${ago(s.lastRunAt)}` : "");
        return (
          <li key={String(s.id)} title={detail} className="flex items-center gap-2 rounded-full border border-line bg-paper px-3 py-1">
            <span className={`h-2 w-2 rounded-full ${dot}`} aria-hidden />
            <span className="text-ink">{s.label}</span>
            {state !== "ok" && <span className="text-ink-3">{state === "off" ? "off" : "unreachable"}</span>}
          </li>
        );
      })}
    </ul>
  );
}
