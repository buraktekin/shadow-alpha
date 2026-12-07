import type { Evidence } from "../types";
import { fetchCurrent, getTickerMaster, tidyEntity, type CurrentFiling } from "./sec";

/**
 * Schedule 13D = someone crossed 5% ownership AND intends to influence the company
 * (activists). Passive holders file 13G instead, which we deliberately ignore.
 * EDGAR renamed the form from "SC 13D" to "SCHEDULE 13D" in December 2024; we read both.
 */
export async function collectActivists(seen: Record<string, number>): Promise<{ evidence: Evidence[]; parsed: string[] }> {
  const [legacy, current] = await Promise.all([
    fetchCurrent("SC 13D").catch(() => [] as CurrentFiling[]),
    fetchCurrent("SCHEDULE 13D").catch(() => [] as CurrentFiling[]),
  ]);
  const tickers = await getTickerMaster();
  return activistEvidence([...legacy, ...current], seen, tickers);
}

export function activistEvidence(
  rows: CurrentFiling[],
  seen: Record<string, number>,
  tickers: Awaited<ReturnType<typeof getTickerMaster>>,
): { evidence: Evidence[]; parsed: string[] } {
  const byAcc = new Map<string, { subject?: CurrentFiling; filer?: CurrentFiling }>();
  for (const r of rows) {
    if (!/^(SC 13D|SCHEDULE 13D)(\/A)?$/.test(r.formType)) continue;
    const slot = byAcc.get(r.accession) ?? {};
    if (/subject/i.test(r.role)) slot.subject = r;
    else slot.filer = r;
    byAcc.set(r.accession, slot);
  }
  const evidence: Evidence[] = [];
  const parsed: string[] = [];
  for (const [acc, { subject, filer }] of byAcc) {
    if (seen[acc] || !subject) continue;
    parsed.push(acc);
    const info = tickers.byCik.get(subject.cik);
    if (!info) continue; // not a listed operating company (e.g. a private fund)
    const amendment = subject.formType.endsWith("/A");
    const actor = filer ? tidyEntity(filer.entityName) : "Undisclosed filer";
    evidence.push({
      id: `13d:${acc}`,
      kind: "activist_stake",
      ticker: info.ticker,
      company: info.name,
      actor,
      actorRole: "Activist (>5%)",
      eventAt: subject.updatedAt,
      actionableAt: subject.updatedAt,
      amendment,
      sourceLabel: amendment ? "SEC 13D amendment" : "SEC 13D",
      url: subject.indexUrl,
      title: amendment
        ? `${actor} updated its activist stake`
        : `${actor} disclosed an activist stake above 5%`,
      tags: [subject.formType],
    });
  }
  return { evidence, parsed };
}
