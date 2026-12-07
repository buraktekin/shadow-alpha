import Link from "next/link";
import { notFound } from "next/navigation";
import { getSignals } from "@/lib/collector";
import { loadStore } from "@/lib/store";
import { scoreEvidence } from "@/lib/scoring";
import { TickerDetail } from "@/components/TickerDetail";

export const dynamic = "force-dynamic";

export default async function TickerPage({ params }: { params: Promise<{ ticker: string }> }) {
  const { ticker: raw } = await params;
  const ticker = decodeURIComponent(raw).toUpperCase();
  if (!/^[A-Z][A-Z0-9-]{0,9}$/.test(ticker)) notFound();

  const data = await getSignals();
  const suggestion = data.suggestions.find((s) => s.ticker === ticker) ?? null;
  const store = await loadStore();
  const now = Date.now();
  const evidence = suggestion?.evidence ?? Object.values(store.evidence).filter((e) => e.ticker === ticker).map((e) => scoreEvidence(e, now));
  const company = suggestion?.company ?? evidence[0]?.company ?? ticker;

  return (
    <>
      <Link href="/" className="text-sm text-ink-2 hover:text-ink">Back to money paths</Link>
      <TickerDetail ticker={ticker} company={company} suggestion={suggestion} evidence={evidence} />
    </>
  );
}
