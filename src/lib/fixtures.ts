/**
 * Sample-data mode (SHADOW_ALPHA_FIXTURES=1). Answers the exact URLs the live collectors
 * call with recorded-format responses, generated relative to "now" so dates stay fresh.
 * People and politicians here are FICTIONAL. The UI shows a banner whenever this is on.
 * Used for development, screenshots and tests — never in production.
 */

const DAY = 86_400_000;

const COMPANIES: [string, string, string, number][] = [
  // ticker, cik, name, base price
  ["AAPL", "320193", "Apple Inc.", 232],
  ["MSFT", "789019", "Microsoft Corp", 438],
  ["NVDA", "1045810", "NVIDIA Corp", 142],
  ["AMZN", "1018724", "Amazon.com Inc", 214],
  ["GOOGL", "1652044", "Alphabet Inc.", 178],
  ["TSLA", "1318605", "Tesla, Inc.", 348],
  ["INTC", "50863", "Intel Corp", 21.4],
  ["AMD", "2488", "Advanced Micro Devices Inc", 131],
  ["PLTR", "1321655", "Palantir Technologies Inc.", 71],
  ["PFE", "78003", "Pfizer Inc", 25.8],
  ["UNH", "731766", "UnitedHealth Group Inc", 318],
  ["NKE", "320187", "Nike, Inc.", 76],
  ["SBUX", "829224", "Starbucks Corp", 98],
  ["DIS", "1744489", "Walt Disney Co", 112],
  ["BA", "12927", "Boeing Co", 162],
  ["F", "37996", "Ford Motor Co", 10.6],
  ["CRWD", "1535527", "CrowdStrike Holdings, Inc.", 352],
  ["XOM", "34088", "Exxon Mobil Corp", 111],
  ["SPY", "884394", "SPDR S&P 500 ETF Trust", 604],
];
const BY_TICKER = new Map(COMPANIES.map((c) => [c[0], c]));
const BY_CIK = new Map(COMPANIES.map((c) => [c[1], c]));

interface F4 {
  acc: string;
  ticker: string;
  owner: string; // EDGAR style: LAST FIRST
  ownerCik: string;
  officerTitle?: string;
  director?: boolean;
  tenPct?: boolean;
  code: "P" | "S" | "A" | "M";
  shares: number;
  priceMul: number; // × base price
  hoursAgo: number;
  planned?: boolean;
}

// Fictional insiders. Scenarios: cluster buys, C-suite buys, planned sales, grants (ignored).
const FORM4: F4[] = [
  { acc: "0000950170-26-100001", ticker: "INTC", owner: "AVERY JORDAN", ownerCik: "9000001", officerTitle: "Chief Executive Officer", code: "P", shares: 240_000, priceMul: 0.97, hoursAgo: 30 },
  { acc: "0000950170-26-100002", ticker: "INTC", owner: "NATARAJAN PRIYA", ownerCik: "9000002", director: true, code: "P", shares: 45_000, priceMul: 0.98, hoursAgo: 52 },
  { acc: "0000950170-26-100003", ticker: "INTC", owner: "BELL MARCUS", ownerCik: "9000003", director: true, code: "P", shares: 20_000, priceMul: 0.99, hoursAgo: 75 },
  { acc: "0000950170-26-100004", ticker: "NKE", owner: "OKAFOR DANIEL", ownerCik: "9000004", officerTitle: "President & CEO", code: "P", shares: 13_500, priceMul: 0.96, hoursAgo: 6 * 24 },
  { acc: "0000950170-26-100005", ticker: "SBUX", owner: "LINDQVIST ELSA", ownerCik: "9000005", officerTitle: "Chair of the Board", code: "P", shares: 30_000, priceMul: 0.95, hoursAgo: 9 * 24 },
  { acc: "0000950170-26-100006", ticker: "PFE", owner: "REYES CARMEN", ownerCik: "9000006", director: true, code: "P", shares: 40_000, priceMul: 0.99, hoursAgo: 4 * 24 },
  { acc: "0000950170-26-100007", ticker: "PFE", owner: "HOLM ANDERS", ownerCik: "9000007", director: true, code: "P", shares: 25_000, priceMul: 0.98, hoursAgo: 5 * 24 },
  { acc: "0000950170-26-100008", ticker: "UNH", owner: "TANAKA KENJI", ownerCik: "9000008", director: true, code: "P", shares: 6_500, priceMul: 0.94, hoursAgo: 12 * 24 },
  { acc: "0000950170-26-100009", ticker: "PLTR", owner: "MORROW CLAIRE", ownerCik: "9000009", officerTitle: "Chief Financial Officer", code: "P", shares: 9_000, priceMul: 0.97, hoursAgo: 20 },
  { acc: "0000950170-26-100010", ticker: "F", owner: "HALVERSON CAPITAL LP", ownerCik: "9000010", tenPct: true, code: "P", shares: 1_200_000, priceMul: 0.98, hoursAgo: 3 * 24 },
  { acc: "0000950170-26-100011", ticker: "TSLA", owner: "VOSS ADRIAN", ownerCik: "9000011", director: true, code: "S", shares: 60_000, priceMul: 1.03, hoursAgo: 2 * 24 },
  { acc: "0000950170-26-100012", ticker: "TSLA", owner: "QUINN ROSALIND", ownerCik: "9000012", officerTitle: "Chief Financial Officer", code: "S", shares: 25_000, priceMul: 1.02, hoursAgo: 4 * 24 },
  { acc: "0000950170-26-100013", ticker: "CRWD", owner: "PARK MINJI", ownerCik: "9000013", officerTitle: "Chief Technology Officer", code: "S", shares: 8_000, priceMul: 1.01, hoursAgo: 26, planned: true },
  { acc: "0000950170-26-100014", ticker: "AAPL", owner: "GRANT ELIAS", ownerCik: "9000014", officerTitle: "SVP Operations", code: "A", shares: 50_000, priceMul: 0, hoursAgo: 10 },
  { acc: "0000950170-26-100015", ticker: "MSFT", owner: "FERREIRA LUCIA", ownerCik: "9000015", officerTitle: "EVP", code: "M", shares: 12_000, priceMul: 0.5, hoursAgo: 14 },
  { acc: "0000950170-26-100016", ticker: "AMD", owner: "STROM VIKTOR", ownerCik: "9000016", officerTitle: "Chief Executive Officer", code: "S", shares: 90_000, priceMul: 1.02, hoursAgo: 7 * 24 },
  { acc: "0000950170-26-100017", ticker: "NVDA", owner: "ADEYEMI TOMI", ownerCik: "9000017", director: true, code: "P", shares: 7_000, priceMul: 0.96, hoursAgo: 15 * 24 },
  { acc: "0000950170-26-100018", ticker: "XOM", owner: "BRANDT HELENA", ownerCik: "9000018", director: true, code: "P", shares: 9_000, priceMul: 0.98, hoursAgo: 8 * 24 },
];

const CONGRESS = [
  { chamber: "senate", first: "Thomas", last: "Garrow", sym: "UNH", type: "Purchase", amount: "$100,001 - $250,000", tradeDaysAgo: 38, discDaysAgo: 6, owner: "Self" },
  { chamber: "house", first: "Dana", last: "Whitfield", sym: "BA", type: "Purchase", amount: "$50,001 - $100,000", tradeDaysAgo: 30, discDaysAgo: 3, owner: "Spouse", district: "OH09" },
  { chamber: "house", first: "Luis", last: "Arcadio", sym: "BA", type: "Purchase", amount: "$15,001 - $50,000", tradeDaysAgo: 25, discDaysAgo: 4, owner: "Self", district: "TX31" },
  { chamber: "house", first: "Dana", last: "Whitfield", sym: "NVDA", type: "Purchase", amount: "$250,001 - $500,000", tradeDaysAgo: 41, discDaysAgo: 10, owner: "Spouse", district: "OH09" },
  { chamber: "senate", first: "Margaret", last: "Ellison", sym: "AMD", type: "Sale (Full)", amount: "$250,001 - $500,000", tradeDaysAgo: 20, discDaysAgo: 2, owner: "Joint" },
  { chamber: "house", first: "Kevin", last: "Draper", sym: "PLTR", type: "Purchase", amount: "$1,001 - $15,000", tradeDaysAgo: 18, discDaysAgo: 1, owner: "Self", district: "FL22" },
  { chamber: "house", first: "Kevin", last: "Draper", sym: "XOM", type: "Purchase", amount: "$15,001 - $50,000", tradeDaysAgo: 26, discDaysAgo: 5, owner: "Self", district: "FL22" },
];

const NEWS = [
  { title: "Disney shares jump as activist pushes for board overhaul (NYSE: DIS)", hoursAgo: 20 },
  { title: "Intel raises guidance as foundry orders improve", hoursAgo: 28 },
  { title: "Pfizer wins contract for next-generation vaccine supply", hoursAgo: 40 },
  { title: "Tesla faces SEC probe over delivery disclosures", hoursAgo: 30 },
  { title: "Nike beats estimates on wholesale recovery", hoursAgo: 60 },
  { title: "Stocks drift as investors await the Fed", hoursAgo: 3 },
];

// ── helpers ────────────────────────────────────────────────────────────────

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const iso = (t: number) => new Date(t).toISOString();
const ymd = (t: number) => iso(t).slice(0, 10);
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Trading-day closes (weekdays) ending today, as a deterministic random walk. */
function series(sym: string, days: number, now: number) {
  const base = BY_TICKER.get(sym)?.[3] ?? 50 + (hash(sym) % 200);
  const r = rng(hash(sym));
  const pts: { t: number; close: number }[] = [];
  let p = base * (0.85 + r() * 0.2);
  const today = Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), new Date(now).getUTCDate());
  const start = today - days * DAY;
  for (let t = start; t <= today; t += DAY) {
    const wd = new Date(t).getUTCDay();
    if (wd === 0 || wd === 6) continue;
    p *= 1 + (r() - 0.48) * 0.032;
    pts.push({ t: t + 14.5 * 3600_000, close: +p.toFixed(2) }); // 09:30 New York
  }
  // Pull the series so its end sits near the base price (keeps sample prices realistic).
  const k = base / pts[pts.length - 1].close;
  // Live wiggle: a smooth function of the current minute, so "real-time" tracking moves.
  const minute = Math.floor(now / 60_000);
  const live = 1 + Math.sin(minute / 7 + (hash(sym) % 10)) * 0.004 + Math.sin(minute / 53) * 0.006;
  return pts.map((x, i) => ({ t: x.t, close: +(x.close * k * (i === pts.length - 1 ? live : 1)).toFixed(2) }));
}

function yahoo(sym: string, url: URL, now: number) {
  if (!BY_TICKER.has(sym)) return JSON.stringify({ chart: { result: null, error: { description: "No data found, symbol may be delisted" } } });
  const range = url.searchParams.get("range") ?? "6mo";
  const days = range === "1d" ? 5 : range === "3mo" ? 92 : range === "1y" ? 366 : range === "2y" ? 731 : 183;
  const s = series(sym, Math.max(days, 5), now);
  const last = s[s.length - 1];
  const prev = s[s.length - 2];
  const d = new Date(now);
  const open = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 14, 30) / 1000;
  const view = range === "1d" ? [last] : s;
  return JSON.stringify({
    chart: {
      result: [
        {
          meta: {
            symbol: sym,
            currency: "USD",
            regularMarketPrice: last.close,
            chartPreviousClose: prev.close,
            previousClose: prev.close,
            regularMarketTime: Math.floor(Math.min(now, last.t + 6.5 * 3600_000) / 1000),
            gmtoffset: -18000,
            currentTradingPeriod: { regular: { start: open, end: open + 6.5 * 3600 } },
          },
          timestamp: view.map((x) => Math.floor(x.t / 1000)),
          indicators: { quote: [{ close: view.map((x) => x.close) }] },
        },
      ],
      error: null,
    },
  });
}

function priceAt(sym: string, t: number, now: number) {
  const s = series(sym, 120, now);
  return (s.find((x) => x.t >= t) ?? s[s.length - 1]).close;
}

function atom(entries: string[]) {
  return `<?xml version="1.0" encoding="ISO-8859-1" ?><feed xmlns="http://www.w3.org/2005/Atom"><title>Latest Filings</title>${entries.join("")}</feed>`;
}
function atomEntry(form: string, name: string, cik: string, role: string, acc: string, t: number) {
  const href = `https://www.sec.gov/Archives/edgar/data/${cik.replace(/^0+/, "")}/${acc.replace(/-/g, "")}/${acc}-index.htm`;
  return `<entry><title>${esc(form)} - ${esc(name)} (${cik.padStart(10, "0")}) (${role})</title><link rel="alternate" type="text/html" href="${href}"/><summary type="html"> &lt;b&gt;Filed:&lt;/b&gt; ${ymd(t)} &lt;b&gt;AccNo:&lt;/b&gt; ${acc}</summary><updated>${iso(t)}</updated><category scheme="https://www.sec.gov/" label="form type" term="${esc(form)}"/><id>urn:tag:sec.gov,2008:accession-number=${acc}</id></entry>`;
}

function form4Xml(f: F4, now: number) {
  const c = BY_TICKER.get(f.ticker)!;
  const t = now - f.hoursAgo * 3600_000;
  const price = +(priceAt(f.ticker, t - DAY, now) * f.priceMul).toFixed(2);
  const ad = f.code === "S" ? "D" : "A";
  return `<?xml version="1.0"?>
<ownershipDocument>
  <schemaVersion>X0508</schemaVersion>
  <documentType>4</documentType>
  <periodOfReport>${ymd(t - DAY)}</periodOfReport>
  <aff10b5One>${f.planned ? 1 : 0}</aff10b5One>
  <issuer><issuerCik>${c[1].padStart(10, "0")}</issuerCik><issuerName>${esc(c[2])}</issuerName><issuerTradingSymbol>${f.ticker}</issuerTradingSymbol></issuer>
  <reportingOwner>
    <reportingOwnerId><rptOwnerCik>${f.ownerCik}</rptOwnerCik><rptOwnerName>${esc(f.owner)}</rptOwnerName></reportingOwnerId>
    <reportingOwnerRelationship>
      <isDirector>${f.director ? 1 : 0}</isDirector><isOfficer>${f.officerTitle ? 1 : 0}</isOfficer><isTenPercentOwner>${f.tenPct ? 1 : 0}</isTenPercentOwner><isOther>0</isOther>
      ${f.officerTitle ? `<officerTitle>${esc(f.officerTitle)}</officerTitle>` : ""}
    </reportingOwnerRelationship>
  </reportingOwner>
  <nonDerivativeTable>
    <nonDerivativeTransaction>
      <securityTitle><value>Common Stock</value></securityTitle>
      <transactionDate><value>${ymd(t - DAY)}</value></transactionDate>
      <transactionCoding><transactionFormType>4</transactionFormType><transactionCode>${f.code}</transactionCode><equitySwapInvolved>0</equitySwapInvolved></transactionCoding>
      <transactionAmounts>
        <transactionShares><value>${f.shares}</value></transactionShares>
        <transactionPricePerShare><value>${price}</value></transactionPricePerShare>
        <transactionAcquiredDisposedCode><value>${ad}</value></transactionAcquiredDisposedCode>
      </transactionAmounts>
      <postTransactionAmounts><sharesOwnedFollowingTransaction><value>${f.shares * 3}</value></sharesOwnedFollowingTransaction></postTransactionAmounts>
      <ownershipNature><directOrIndirectOwnership><value>D</value></directOrIndirectOwnership></ownershipNature>
    </nonDerivativeTransaction>
  </nonDerivativeTable>
  ${f.planned ? "<footnotes><footnote id=\"F1\">Sale effected pursuant to a Rule 10b5-1 trading plan adopted earlier in the year.</footnote></footnotes>" : ""}
</ownershipDocument>`;
}

function rss(items: { title: string; t: number; link: string }[]) {
  return `<?xml version="1.0"?><rss version="2.0"><channel><title>Sample</title>${items
    .map((i) => `<item><title>${esc(i.title)}</title><link>${i.link}</link><description>${esc(i.title)}</description><pubDate>${new Date(i.t).toUTCString()}</pubDate></item>`)
    .join("")}</channel></rss>`;
}

// ── router ─────────────────────────────────────────────────────────────────

export async function fixtureFor(raw: string): Promise<string | null> {
  const now = Date.now();
  const url = new URL(raw);
  const host = url.hostname;

  if (host === "www.sec.gov" && url.pathname === "/files/company_tickers.json") {
    return JSON.stringify(Object.fromEntries(COMPANIES.map((c, i) => [i, { cik_str: Number(c[1]), ticker: c[0], title: c[2] }])));
  }
  if (host === "www.sec.gov" && url.pathname === "/cgi-bin/browse-edgar") {
    const type = url.searchParams.get("type");
    if (url.searchParams.get("start") !== "0") return atom([]);
    if (type === "4") {
      return atom(
        FORM4.flatMap((f) => {
          const c = BY_TICKER.get(f.ticker)!;
          const t = now - f.hoursAgo * 3600_000;
          return [atomEntry("4", f.owner, f.ownerCik, "Reporting", f.acc, t), atomEntry("4", c[2].toUpperCase(), c[1], "Issuer", f.acc, t)];
        }),
      );
    }
    if (type === "SC 13D") {
      const t = now - 22 * 3600_000;
      const acc = "0000921895-26-200001";
      return atom([
        atomEntry("SC 13D", "WALT DISNEY CO", "1744489", "Subject", acc, t),
        atomEntry("SC 13D", "NORTHGATE VALUE PARTNERS LP", "9100001", "Filed by", acc, t),
      ]);
    }
    return atom([]);
  }
  const m = /^\/Archives\/edgar\/data\/(\d+)\/(\d{18})\/(index\.json|form4\.xml)$/.exec(url.pathname);
  if (host === "www.sec.gov" && m) {
    const f = FORM4.find((x) => x.acc.replace(/-/g, "") === m[2]);
    if (!f) return null;
    if (m[3] === "index.json") {
      return JSON.stringify({ directory: { item: [{ name: `${f.acc}-index.htm` }, { name: "xslF345X05" }, { name: "form4.xml" }] } });
    }
    return form4Xml(f, now);
  }
  if (host === "financialmodelingprep.com") {
    if (url.searchParams.get("page") !== "0") return "[]";
    const chamber = url.pathname.includes("senate") ? "senate" : "house";
    return JSON.stringify(
      CONGRESS.filter((c) => c.chamber === chamber).map((c) => ({
        symbol: c.sym,
        disclosureDate: ymd(now - c.discDaysAgo * DAY),
        transactionDate: ymd(now - c.tradeDaysAgo * DAY),
        firstName: c.first,
        lastName: c.last,
        office: `${c.first} ${c.last}`,
        district: c.district,
        owner: c.owner,
        assetDescription: BY_TICKER.get(c.sym)?.[2],
        assetType: "Stock",
        type: c.type,
        amount: c.amount,
        link: "https://example.com/sample-disclosure",
      })),
    );
  }
  if (host === "query1.finance.yahoo.com") {
    const sym = decodeURIComponent(url.pathname.split("/").pop() ?? "");
    return yahoo(sym, url, now);
  }
  if (host === "www.cnbc.com" && url.pathname.includes("15839069")) {
    return rss(NEWS.map((n, i) => ({ title: n.title, t: now - n.hoursAgo * 3600_000, link: `https://example.com/sample-news/${i}` })));
  }
  if (host === "www.benzinga.com") return null; // simulate a broken feed
  if (["www.cnbc.com", "feeds.marketwatch.com", "finance.yahoo.com", "rss.nytimes.com", "www.prnewswire.com", "www.globenewswire.com"].includes(host)) {
    return rss([]);
  }
  return null;
}

export const FIXTURE_COMPANIES = BY_CIK;
