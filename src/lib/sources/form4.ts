import { fetchJson, fetchText, mapLimited, errMsg } from "../http";
import { SEC_RATE_PER_SEC } from "../config";
import type { Evidence } from "../types";
import {
  fetchCurrent,
  getTickerMaster,
  normalizeTicker,
  secHeaders,
  stripCik,
  textOf,
  valueOf,
  xml,
  type CurrentFiling,
  type TickerMaster,
} from "./sec";

/**
 * Form 4 = a company insider reporting a change in ownership, due within 2 business days.
 * Only two transaction codes are real market decisions:
 *   P — open-market or private purchase with the insider's own money  → bullish
 *   S — open-market or private sale                                    → mildly bearish
 * Grants (A), option exercises (M), tax withholding (F), gifts (G) etc. are ignored.
 */

export interface ParsedForm4 {
  ticker: string;
  issuerName: string;
  issuerCik: string;
  owner: string;
  role: string;
  roleWeight: number;
  planned: boolean;
  amendment: boolean;
  buys: { shares: number; value: number; price: number; date: number }[];
  sells: { shares: number; value: number; price: number; date: number }[];
}

const isTrue = (v: unknown) => /^(1|true)$/i.test(valueOf(v));

export function roleOf(rel: Record<string, unknown>): { role: string; weight: number } {
  const title = textOf(rel.officerTitle);
  const t = title.toLowerCase();
  if (/chief executive|\bceo\b|chief financial|\bcfo\b|\bchair|\bpresident\b/.test(t)) {
    return { role: title || "C-suite", weight: 1.5 };
  }
  if (isTrue(rel.isOfficer)) return { role: title || "Officer", weight: 1.2 };
  if (isTrue(rel.isDirector)) return { role: "Director", weight: 1.0 };
  if (isTrue(rel.isTenPercentOwner)) return { role: "10% owner", weight: 0.8 };
  return { role: title || "Insider", weight: 0.8 };
}

export function parseForm4(body: string): ParsedForm4 | null {
  const doc = xml.parse(body)?.ownershipDocument;
  if (!doc) return null;
  const issuer = doc.issuer ?? {};
  const rawSym = textOf(issuer.issuerTradingSymbol);
  if (!rawSym || /^(none|n\/a|na)$/i.test(rawSym)) return null;

  const owners: Record<string, unknown>[] = doc.reportingOwner ?? [];
  const firstOwner = owners[0] ?? {};
  const ownerName = textOf((firstOwner.reportingOwnerId as Record<string, unknown>)?.rptOwnerName);
  // With several joint filers, use the strongest role among them.
  let best = { role: "Insider", weight: 0 };
  for (const o of owners) {
    const r = roleOf((o.reportingOwnerRelationship as Record<string, unknown>) ?? {});
    if (r.weight > best.weight) best = r;
  }

  const footnotes: unknown[] = doc.footnotes?.footnote ?? [];
  const footText = footnotes.map(textOf).join(" ");
  const planned = isTrue(doc.aff10b5One) || /10b5-1/i.test(footText);

  const buys: ParsedForm4["buys"] = [];
  const sells: ParsedForm4["sells"] = [];
  const txs: Record<string, unknown>[] = doc.nonDerivativeTable?.nonDerivativeTransaction ?? [];
  for (const tx of txs) {
    const code = textOf((tx.transactionCoding as Record<string, unknown>)?.transactionCode).toUpperCase();
    if (code !== "P" && code !== "S") continue;
    const amounts = (tx.transactionAmounts as Record<string, unknown>) ?? {};
    const shares = Number(valueOf(amounts.transactionShares)) || 0;
    const price = Number(valueOf(amounts.transactionPricePerShare)) || 0;
    const ad = valueOf(amounts.transactionAcquiredDisposedCode).toUpperCase();
    const date = Date.parse(valueOf(tx.transactionDate)) || 0;
    if (shares <= 0) continue;
    const row = { shares, price, value: shares * price, date };
    // Guard against mis-coded rows: a purchase must be an acquisition, a sale a disposition.
    if (code === "P" && ad !== "D") buys.push(row);
    if (code === "S" && ad !== "A") sells.push(row);
  }

  return {
    ticker: normalizeTicker(rawSym),
    issuerName: textOf(issuer.issuerName),
    issuerCik: stripCik(textOf(issuer.issuerCik)),
    owner: tidyName(ownerName),
    role: best.role,
    roleWeight: best.weight || 0.8,
    planned,
    amendment: textOf(doc.documentType) === "4/A",
    buys,
    sells,
  };
}

/** "SMITH JOHN A" → "John A Smith" (EDGAR lists last name first). */
export function tidyName(raw: string): string {
  const parts = raw.trim().split(/\s+/);
  if (parts.length < 2 || raw !== raw.toUpperCase()) return raw.trim();
  const cap = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();
  const [last, ...rest] = parts;
  return [...rest, last].map(cap).join(" ");
}

/** Build evidence from a parsed filing. One item per direction per filing. */
export function form4Evidence(
  f: ParsedForm4,
  accession: string,
  filedAt: number,
  url: string,
  tickers: TickerMaster | null,
): Evidence[] {
  // Trust the SEC ticker list over what filers type; fall back to the filing's symbol.
  const known = tickers?.byCik.get(f.issuerCik);
  const ticker = known?.ticker ?? f.ticker;
  if (tickers && !known && !tickers.byTicker.has(ticker)) return [];
  const company = known?.name ?? f.issuerName;
  const out: Evidence[] = [];
  for (const [rows, kind] of [
    [f.buys, "insider_buy"],
    [f.sells, "insider_sell"],
  ] as const) {
    if (!rows.length) continue;
    const shares = rows.reduce((s, r) => s + r.shares, 0);
    const value = rows.reduce((s, r) => s + r.value, 0);
    const eventAt = Math.min(...rows.map((r) => r.date || filedAt));
    const avg = shares ? value / shares : 0;
    const verb = kind === "insider_buy" ? "bought" : "sold";
    out.push({
      id: `f4:${accession}:${kind}`,
      kind,
      ticker,
      company,
      actor: f.owner,
      actorRole: f.role,
      valueUsd: value > 0 ? value : undefined,
      shares,
      pricePerShare: avg || undefined,
      eventAt,
      actionableAt: filedAt,
      planned: f.planned,
      amendment: f.amendment,
      sourceLabel: "SEC Form 4",
      url,
      title: `${f.owner} (${f.role}) ${verb} ${Math.round(shares).toLocaleString("en-US")} shares`,
      tags: [kind === "insider_buy" ? "P" : "S", ...(f.planned ? ["10b5-1"] : [])],
    });
  }
  return out;
}

/** Find the Form 4 XML document inside a filing folder. */
async function primaryXmlUrl(f: CurrentFiling): Promise<string> {
  const folder = f.indexUrl.replace(/[^/]+$/, "");
  const idx = await fetchJson<{ directory: { item: { name: string }[] } }>(folder + "index.json", {
    headers: secHeaders(),
  });
  const doc = idx.directory.item.find((i) => /\.xml$/i.test(i.name) && !/^R\d+\.xml$/i.test(i.name) && i.name !== "FilingSummary.xml");
  if (!doc) throw new Error("no XML document in filing");
  return folder + doc.name;
}

export interface CollectResult {
  evidence: Evidence[];
  parsed: string[];
  failed: number;
  listed: number;
}

/** Download and parse a batch of Form 4 filings (rate-limited for SEC fair access). */
export async function processForm4Filings(todo: CurrentFiling[]): Promise<CollectResult> {
  const tickers = await getTickerMaster().catch(() => null);
  const results = await mapLimited(todo, 3, SEC_RATE_PER_SEC / 2, async (f) => {
    const url = await primaryXmlUrl(f);
    const parsed = parseForm4(await fetchText(url, { headers: secHeaders() }));
    return parsed ? form4Evidence(parsed, f.accession, f.updatedAt, f.indexUrl, tickers) : [];
  });
  const evidence: Evidence[] = [];
  const parsed: string[] = [];
  let failed = 0;
  results.forEach((r, i) => {
    if (r.status === "fulfilled") {
      evidence.push(...r.value);
      parsed.push(todo[i].accession);
    } else {
      failed++;
      if (failed === 1) console.warn("[form4]", errMsg(r.reason));
    }
  });
  return { evidence, parsed, failed, listed: todo.length };
}

/** Fetch the newest Form 4 filings that we haven't parsed yet. */
export async function collectForm4(seen: Record<string, number>, maxNew = 120): Promise<CollectResult> {
  const listing = await fetchCurrent("4", 2);
  // Each filing is listed once per party; keep the Issuer row (has the company's CIK).
  const byAcc = new Map<string, CurrentFiling>();
  for (const f of listing) {
    if (f.formType !== "4" && f.formType !== "4/A") continue;
    if (!byAcc.has(f.accession) || f.role === "Issuer") byAcc.set(f.accession, f);
  }
  const todo = [...byAcc.values()].filter((f) => !seen[f.accession]).slice(0, maxNew);
  const r = await processForm4Filings(todo);
  return { ...r, listed: byAcc.size };
}
