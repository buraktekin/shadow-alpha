import { XMLParser } from "fast-xml-parser";
import { config } from "../config";
import { fetchJson, fetchText } from "../http";

/** SEC rejects anonymous traffic. This header must name you and give a contact email. */
export function secHeaders(): Record<string, string> {
  return {
    "User-Agent": config.secUserAgent || "shadow-alpha research (set SEC_USER_AGENT) admin@localhost",
    Accept: "application/json, application/atom+xml, application/xml, text/xml, */*",
  };
}

export const xml = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  textNodeName: "#text",
  parseTagValue: false, // keep "0001234" as a string, not a number
  trimValues: true,
  isArray: (name) =>
    [
      "entry",
      "item",
      "reportingOwner",
      "nonDerivativeTransaction",
      "footnote",
      "link",
      "category",
    ].includes(name),
});

// ── Ticker master (CIK ↔ ticker ↔ name) ────────────────────────────────────

export interface TickerInfo {
  cik: string;
  ticker: string;
  name: string;
}

export interface TickerMaster {
  byTicker: Map<string, TickerInfo>;
  /** CIK (no leading zeros) → primary ticker (first listed by SEC = most liquid class). */
  byCik: Map<string, TickerInfo>;
  loadedAt: number;
}

let master: TickerMaster | null = null;

export function normalizeTicker(raw: string): string {
  return raw.trim().toUpperCase().replace(/[./]/g, "-");
}

export const stripCik = (cik: string | number) => String(cik).replace(/^0+/, "");

export async function getTickerMaster(): Promise<TickerMaster> {
  if (master && Date.now() - master.loadedAt < 24 * 3600_000) return master;
  const data = await fetchJson<Record<string, { cik_str: number; ticker: string; title: string }>>(
    "https://www.sec.gov/files/company_tickers.json",
    { headers: secHeaders(), timeoutMs: 20_000 },
  );
  const byTicker = new Map<string, TickerInfo>();
  const byCik = new Map<string, TickerInfo>();
  for (const row of Object.values(data)) {
    const info: TickerInfo = {
      cik: stripCik(row.cik_str),
      ticker: normalizeTicker(row.ticker),
      name: row.title,
    };
    byTicker.set(info.ticker, info);
    if (!byCik.has(info.cik)) byCik.set(info.cik, info);
  }
  master = { byTicker, byCik, loadedAt: Date.now() };
  return master;
}

export function resetTickerMasterForTests() {
  master = null;
}

// ── "Latest filings" Atom feed ─────────────────────────────────────────────

export interface CurrentFiling {
  accession: string; // 0001234567-25-000001
  formType: string;
  /** CIK of the entity this entry is about (each filing appears once per party). */
  cik: string;
  entityName: string;
  role: string; // "Reporting", "Issuer", "Subject", "Filed by"
  indexUrl: string;
  updatedAt: number;
}

const TITLE_RE = /^(.+?) - (.+) \((\d{10})\) \(([^)]+)\)\s*$/;

export function parseCurrentAtom(body: string): CurrentFiling[] {
  const doc = xml.parse(body);
  const entries: unknown[] = doc?.feed?.entry ?? [];
  const out: CurrentFiling[] = [];
  for (const raw of entries) {
    const e = raw as Record<string, unknown>;
    const title = textOf(e.title);
    const m = TITLE_RE.exec(title);
    if (!m) continue;
    const links = (e.link as Record<string, string>[] | undefined) ?? [];
    const href = links[0]?.["@_href"] ?? "";
    const id = textOf(e.id);
    const acc = /accession-number=([\d-]+)/.exec(id)?.[1] ?? /(\d{10}-\d{2}-\d{6})/.exec(href)?.[1];
    if (!acc) continue;
    out.push({
      accession: acc,
      formType: m[1].trim(),
      entityName: m[2].trim(),
      cik: stripCik(m[3]),
      role: m[4].trim(),
      indexUrl: href,
      updatedAt: Date.parse(textOf(e.updated)) || Date.now(),
    });
  }
  return out;
}

export function currentFeedUrl(type: string, start = 0, count = 100) {
  const t = encodeURIComponent(type);
  return `https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=${t}&company=&dateb=&owner=include&start=${start}&count=${count}&output=atom`;
}

export async function fetchCurrent(type: string, pages = 1): Promise<CurrentFiling[]> {
  const all: CurrentFiling[] = [];
  for (let p = 0; p < pages; p++) {
    const body = await fetchText(currentFeedUrl(type, p * 100, 100), { headers: secHeaders() });
    all.push(...parseCurrentAtom(body));
  }
  return all;
}

/** "NORTHGATE VALUE PARTNERS LP" → "Northgate Value Partners LP". Leaves mixed-case names alone. */
export function tidyEntity(raw: string): string {
  if (raw !== raw.toUpperCase()) return raw;
  const keep = new Set(["LP", "LLC", "L.P.", "LLP", "II", "III", "IV", "USA", "US", "ETF", "REIT", "AG", "SA", "NV", "PLC", "LTD"]);
  return raw
    .toLowerCase()
    .split(/\s+/)
    .map((w) => (keep.has(w.toUpperCase()) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}

export function textOf(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") return String(v);
  if (typeof v === "object" && "#text" in (v as object)) return String((v as { "#text": unknown })["#text"]);
  return "";
}

/** EDGAR wraps most Form 4 scalar fields in a <value> element. */
export function valueOf(v: unknown): string {
  if (v && typeof v === "object" && "value" in (v as object)) return textOf((v as { value: unknown }).value);
  return textOf(v);
}
