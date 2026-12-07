import { fetchText, mapLimited } from "../http";
import type { Evidence, SourceHealth } from "../types";
import { getTickerMaster, normalizeTicker, textOf, xml, type TickerMaster } from "./sec";

/**
 * News is context, never a suggestion on its own: it only adds or subtracts a little
 * from tickers that already have hard evidence (insider, Congress or activist money).
 * Tickers are only accepted when they appear in an explicit form ($NVDA, (NASDAQ: NVDA),
 * or a known company name) AND exist in the SEC ticker list.
 */

export interface NewsSource {
  id: string;
  label: string;
  url: string;
}

export const NEWS_SOURCES: NewsSource[] = [
  { id: "cnbc-markets", label: "CNBC Markets", url: "https://www.cnbc.com/id/20910258/device/rss/rss.html" },
  { id: "cnbc-investing", label: "CNBC Investing", url: "https://www.cnbc.com/id/15839069/device/rss/rss.html" },
  { id: "marketwatch", label: "MarketWatch", url: "https://feeds.marketwatch.com/marketwatch/topstories/" },
  { id: "yahoo", label: "Yahoo Finance", url: "https://finance.yahoo.com/news/rssindex" },
  { id: "nyt", label: "NYT Business", url: "https://rss.nytimes.com/services/xml/rss/nyt/Business.xml" },
  { id: "benzinga", label: "Benzinga", url: "https://www.benzinga.com/feed" },
  { id: "prnewswire", label: "PR Newswire", url: "https://www.prnewswire.com/rss/financial-services-latest-news/financial-services-latest-news-list.rss" },
  { id: "globenewswire", label: "GlobeNewswire", url: "https://www.globenewswire.com/RssFeed/orgclass/1/feedTitle/GlobeNewswire%20-%20News%20about%20Public%20Companies" },
];

/** [phrase, points, label]. Matched on word boundaries, case-insensitive. */
const POSITIVE: [string, number, string][] = [
  ["raises guidance", 10, "Raised guidance"],
  ["raised guidance", 10, "Raised guidance"],
  ["raises full-year", 9, "Raised guidance"],
  ["beats estimates", 7, "Earnings beat"],
  ["beat estimates", 7, "Earnings beat"],
  ["tops estimates", 7, "Earnings beat"],
  ["record revenue", 6, "Record revenue"],
  ["upgraded to buy", 8, "Analyst upgrade"],
  ["upgrades to buy", 8, "Analyst upgrade"],
  ["price target raised", 5, "Target raised"],
  ["raises price target", 5, "Target raised"],
  ["share repurchase", 5, "Buyback"],
  ["buyback", 5, "Buyback"],
  ["dividend increase", 5, "Dividend raise"],
  ["raises dividend", 5, "Dividend raise"],
  ["fda approval", 10, "FDA approval"],
  ["fda approves", 10, "FDA approval"],
  ["breakthrough therapy", 7, "FDA breakthrough"],
  ["awarded contract", 6, "Contract win"],
  ["wins contract", 6, "Contract win"],
  ["to be acquired", 12, "Takeover target"],
  ["agreed to acquire", 6, "Acquisition"],
  ["strategic alternatives", 8, "Strategic review"],
  ["insider buying", 6, "Insider buying"],
];

const NEGATIVE: [string, number, string][] = [
  ["cuts guidance", -10, "Guidance cut"],
  ["lowers guidance", -10, "Guidance cut"],
  ["lowered guidance", -10, "Guidance cut"],
  ["misses estimates", -7, "Earnings miss"],
  ["missed estimates", -7, "Earnings miss"],
  ["downgraded to sell", -8, "Analyst downgrade"],
  ["downgrades to sell", -8, "Analyst downgrade"],
  ["sec investigation", -12, "SEC investigation"],
  ["sec probe", -12, "SEC investigation"],
  ["class action", -6, "Lawsuit"],
  ["accounting irregularities", -14, "Accounting issue"],
  ["chapter 11", -16, "Bankruptcy"],
  ["files for bankruptcy", -16, "Bankruptcy"],
  ["going concern", -12, "Going-concern warning"],
  ["complete response letter", -10, "FDA setback"],
  ["recall", -5, "Recall"],
  ["delisting", -10, "Delisting risk"],
  ["short seller report", -8, "Short report"],
];

const compile = (rows: [string, number, string][]) =>
  rows.map(([p, pts, label]) => ({ re: new RegExp(`\\b${p.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&")}\\b`, "i"), pts, label }));
const POS = compile(POSITIVE);
const NEG = compile(NEGATIVE);

/** Company names that unambiguously identify a listed stock in headlines. */
const ALIASES: [RegExp, string][] = [
  [/\bnvidia\b/i, "NVDA"], [/\bapple\b(?! (?:watch|music|tv|pay)\b)/i, "AAPL"], [/\bmicrosoft\b/i, "MSFT"],
  [/\bamazon\b/i, "AMZN"], [/\balphabet\b|\bgoogle\b/i, "GOOGL"], [/\bmeta platforms\b|\bfacebook parent\b/i, "META"],
  [/\btesla\b/i, "TSLA"], [/\bbroadcom\b/i, "AVGO"], [/\bnetflix\b/i, "NFLX"], [/\bintel\b/i, "INTC"],
  [/\boracle\b/i, "ORCL"], [/\bsalesforce\b/i, "CRM"], [/\badobe\b/i, "ADBE"], [/\bpalantir\b/i, "PLTR"],
  [/\bjpmorgan\b/i, "JPM"], [/\bgoldman sachs\b/i, "GS"], [/\bmorgan stanley\b/i, "MS"], [/\bbank of america\b/i, "BAC"],
  [/\bwells fargo\b/i, "WFC"], [/\bcitigroup\b/i, "C"], [/\bberkshire hathaway\b/i, "BRK-B"], [/\bmastercard\b/i, "MA"],
  [/\bwalmart\b/i, "WMT"], [/\bcostco\b/i, "COST"], [/\bhome depot\b/i, "HD"], [/\bstarbucks\b/i, "SBUX"],
  [/\bmcdonald'?s\b/i, "MCD"], [/\bcoca-cola\b/i, "KO"], [/\bpepsico\b/i, "PEP"], [/\bpfizer\b/i, "PFE"],
  [/\bmoderna\b/i, "MRNA"], [/\beli lilly\b/i, "LLY"], [/\bnovo nordisk\b/i, "NVO"], [/\bjohnson & johnson\b/i, "JNJ"],
  [/\bmerck\b/i, "MRK"], [/\babbvie\b/i, "ABBV"], [/\bunitedhealth\b/i, "UNH"], [/\bexxon\b/i, "XOM"],
  [/\bchevron\b/i, "CVX"], [/\bboeing\b/i, "BA"], [/\blockheed martin\b/i, "LMT"], [/\bdisney\b/i, "DIS"],
  [/\buber\b/i, "UBER"], [/\bairbnb\b/i, "ABNB"], [/\bcoinbase\b/i, "COIN"], [/\bmicron\b/i, "MU"],
  [/\bqualcomm\b/i, "QCOM"], [/\btaiwan semiconductor\b|\btsmc\b/i, "TSM"], [/\basml\b/i, "ASML"],
  [/\bsuper micro\b/i, "SMCI"], [/\bcrowdstrike\b/i, "CRWD"], [/\bsnowflake\b/i, "SNOW"], [/\bshopify\b/i, "SHOP"],
  [/\bpaypal\b/i, "PYPL"], [/\bford motor\b/i, "F"], [/\bgeneral motors\b/i, "GM"], [/\brivian\b/i, "RIVN"],
  [/\bcaterpillar\b/i, "CAT"], [/\bverizon\b/i, "VZ"], [/\bamd\b|\badvanced micro devices\b/i, "AMD"],
  [/\bibm\b/i, "IBM"], [/\bnike\b/i, "NKE"], [/\bdelta air lines\b/i, "DAL"], [/\bunitedhealth group\b/i, "UNH"],
];

const EXPLICIT = [
  /\$([A-Z]{1,5}(?:\.[A-Z])?)\b/g,
  /\((?:NASDAQ|NYSE|NYSE American|NYSE Arca|AMEX|Nasdaq|Cboe)\s*:\s*([A-Z]{1,5}(?:\.[A-Z])?)\)/g,
  /\b(?:NASDAQ|NYSE)\s*:\s*([A-Z]{1,5}(?:\.[A-Z])?)\b/g,
];

export function extractTickers(text: string, tickers: TickerMaster): string[] {
  const found = new Set<string>();
  for (const pat of EXPLICIT) {
    for (const m of text.matchAll(new RegExp(pat.source, pat.flags))) {
      const sym = normalizeTicker(m[1]);
      if (tickers.byTicker.has(sym)) found.add(sym);
    }
  }
  for (const [re, sym] of ALIASES) if (re.test(text) && tickers.byTicker.has(sym)) found.add(sym);
  return [...found].slice(0, 4); // roundups mentioning many names are weak evidence anyway
}

export function scoreHeadline(text: string): { points: number; tags: string[] } {
  let points = 0;
  const tags: string[] = [];
  for (const k of [...POS, ...NEG]) {
    if (k.re.test(text)) {
      points += k.pts;
      if (!tags.includes(k.label)) tags.push(k.label);
    }
  }
  return { points, tags };
}

function strip(html: string): string {
  return html
    .replace(/<[^>]{0,2000}>/g, " ")
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, " ")
    .trim();
}

export function parseFeed(body: string): { title: string; summary: string; link: string; publishedAt: number }[] {
  const doc = xml.parse(body);
  const items: Record<string, unknown>[] = doc?.rss?.channel?.item ?? doc?.feed?.entry ?? [];
  return items
    .map((it) => {
      const links = it.link as unknown;
      const link = Array.isArray(links)
        ? (links[0]?.["@_href"] ?? textOf(links[0]))
        : textOf(links) || textOf(it.guid);
      return {
        title: strip(textOf(it.title)),
        summary: strip(textOf(it.description) || textOf(it.summary)).slice(0, 400),
        link,
        publishedAt: Date.parse(textOf(it.pubDate) || textOf(it.published) || textOf(it.updated)) || 0,
      };
    })
    .filter((i) => i.title && i.link && i.publishedAt);
}

export function newsEvidence(
  source: NewsSource,
  items: ReturnType<typeof parseFeed>,
  tickers: TickerMaster,
): Evidence[] {
  const out: Evidence[] = [];
  for (const it of items) {
    // Score the headline only — summaries are often boilerplate about other companies.
    const { points, tags } = scoreHeadline(it.title);
    if (points === 0) continue;
    const syms = extractTickers(`${it.title} ${it.summary}`, tickers);
    for (const sym of syms) {
      out.push({
        id: `news:${sym}:${it.link}`,
        kind: points > 0 ? "news_positive" : "news_negative",
        ticker: sym,
        company: tickers.byTicker.get(sym)?.name ?? sym,
        actor: source.label,
        eventAt: it.publishedAt,
        actionableAt: it.publishedAt,
        sourceLabel: source.label,
        url: it.link,
        title: it.title,
        tags,
        headlinePoints: points,
      });
    }
  }
  return out;
}

export async function collectNews(): Promise<{ evidence: Evidence[]; health: SourceHealth[] }> {
  const tickers = await getTickerMaster();
  const results = await mapLimited(NEWS_SOURCES, 4, 20, async (s) => {
    const body = await fetchText(s.url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; shadow-alpha/0.1)", Accept: "application/rss+xml, application/xml, text/xml" },
      timeoutMs: 8000,
      retries: 1,
    });
    return parseFeed(body);
  });
  const evidence: Evidence[] = [];
  const health: SourceHealth[] = [];
  results.forEach((r, i) => {
    const s = NEWS_SOURCES[i];
    if (r.status === "fulfilled") {
      const ev = newsEvidence(s, r.value, tickers);
      evidence.push(...ev);
      health.push({ id: `news:${s.id}`, label: s.label, ok: true, enabled: true, lastRunAt: Date.now(), itemCount: r.value.length });
    } else {
      health.push({ id: `news:${s.id}`, label: s.label, ok: false, enabled: true, lastRunAt: Date.now(), error: String((r.reason as Error)?.message ?? r.reason).slice(0, 120) });
    }
  });
  return { evidence, health };
}
