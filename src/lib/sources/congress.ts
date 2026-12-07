import { config } from "../config";
import { fetchJson } from "../http";
import type { Evidence } from "../types";
import { getTickerMaster, normalizeTicker, type TickerMaster } from "./sec";

/**
 * Congressional stock trades, disclosed under the STOCK Act.
 * Members have up to 45 days to disclose, so a trade is only "actionable" from its
 * disclosure date — that is the date we score and benchmark from, never the trade date.
 * Amounts are disclosed as ranges; we keep the range and use its midpoint for sizing.
 *
 * Provider: Financial Modeling Prep (needs FMP_API_KEY). The official House/Senate sites
 * publish PDFs and a gated search form, which can't be parsed reliably.
 */

interface FmpTrade {
  symbol?: string;
  disclosureDate?: string;
  transactionDate?: string;
  firstName?: string;
  lastName?: string;
  office?: string;
  district?: string;
  owner?: string;
  assetDescription?: string;
  assetType?: string;
  type?: string;
  amount?: string;
  link?: string;
}

export function parseAmountRange(raw: string | undefined): [number, number] | undefined {
  if (!raw) return undefined;
  const nums = (raw.match(/[\d,]+(?:\.\d+)?/g) ?? []).map((n) => Number(n.replace(/,/g, ""))).filter((n) => n > 0);
  if (!nums.length) return undefined;
  if (nums.length === 1) return /\+|over/i.test(raw) ? [nums[0], nums[0] * 2] : [nums[0], nums[0]];
  return [Math.min(nums[0], nums[1]), Math.max(nums[0], nums[1])];
}

/** Disclosure dates have no time; treat them as public at the end of that US trading day. */
function endOfDayET(date: string): number {
  // 21:00 UTC ≈ 16:00–17:00 New York depending on DST — conservative (after the close).
  const t = Date.parse(`${date.slice(0, 10)}T21:00:00Z`);
  return Number.isFinite(t) ? t : NaN;
}

export function congressEvidence(rows: FmpTrade[], chamber: "House" | "Senate", tickers: TickerMaster | null): Evidence[] {
  const out: Evidence[] = [];
  for (const r of rows) {
    const sym = normalizeTicker(r.symbol ?? "");
    if (!sym || sym === "--" || sym === "N-A") continue;
    if (r.assetType && !/stock|equity|share/i.test(r.assetType)) continue; // skip bonds, funds, crypto
    if (/option/i.test(r.assetType ?? "")) continue;
    const t = (r.type ?? "").toLowerCase();
    const kind = t.startsWith("purchase") ? "congress_buy" : t.startsWith("sale") ? "congress_sell" : null;
    if (!kind) continue; // exchanges, receipts
    const actionableAt = endOfDayET(r.disclosureDate ?? "");
    if (!Number.isFinite(actionableAt)) continue;
    const info = tickers?.byTicker.get(sym);
    if (tickers && !info) continue;
    const eventAt = Date.parse(r.transactionDate ?? "") || actionableAt;
    const range = parseAmountRange(r.amount);
    const name = [r.firstName, r.lastName].filter(Boolean).join(" ").trim() || r.office || "Member of Congress";
    const title = chamber === "Senate" ? `Sen. ${name}` : `Rep. ${name}`;
    const tradeDay = Date.parse((r.transactionDate ?? "").slice(0, 10));
    const discDay = Date.parse((r.disclosureDate ?? "").slice(0, 10));
    const lagDays = Number.isFinite(tradeDay) ? Math.max(0, Math.round((discDay - tradeDay) / 86_400_000)) : 0;
    const who = r.owner && !/self/i.test(r.owner) ? ` (${r.owner.toLowerCase()})` : "";
    out.push({
      id: `cg:${chamber}:${sym}:${name}:${r.transactionDate}:${r.disclosureDate}:${r.type}:${r.amount}`,
      kind,
      ticker: sym,
      company: info?.name ?? r.assetDescription ?? sym,
      actor: title,
      actorRole: `${chamber}${r.district ? ` · ${r.district}` : ""}${who}`,
      valueRange: range,
      eventAt,
      actionableAt,
      sourceLabel: `${chamber} disclosure`,
      url: r.link || "https://disclosures-clerk.house.gov/FinancialDisclosure",
      title: `${title}${who} ${kind === "congress_buy" ? "bought" : "sold"} ${r.amount ?? ""} · disclosed ${lagDays}d later`,
      tags: [r.type ?? "", `lag ${lagDays}d`],
    });
  }
  return out;
}

export async function collectCongress(): Promise<Evidence[]> {
  if (!config.fmpApiKey && !config.fixtures) throw new Error("FMP_API_KEY not set");
  const tickers = await getTickerMaster().catch(() => null);
  const key = encodeURIComponent(config.fmpApiKey);
  const out: Evidence[] = [];
  for (const [chamber, path] of [
    ["Senate", "senate-latest"],
    ["House", "house-latest"],
  ] as const) {
    for (let page = 0; page < 3; page++) {
      const rows = await fetchJson<FmpTrade[]>(
        `https://financialmodelingprep.com/stable/${path}?page=${page}&limit=100&apikey=${key}`,
      );
      if (!Array.isArray(rows) || rows.length === 0) break;
      out.push(...congressEvidence(rows, chamber, tickers));
    }
  }
  return out;
}
