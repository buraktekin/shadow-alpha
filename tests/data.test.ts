import { beforeAll, describe, expect, it } from "vitest";

process.env.SHADOW_ALPHA_FIXTURES = "1";
process.env.DATA_DIR = "/tmp/shadow-alpha-test-" + process.pid;

const { fixtureFor } = await import("@/lib/fixtures");
const { parseForm4, tidyName, form4Evidence } = await import("@/lib/sources/form4");
const { parseCurrentAtom, getTickerMaster, currentFeedUrl } = await import("@/lib/sources/sec");
const { parseAmountRange, congressEvidence } = await import("@/lib/sources/congress");
const { extractTickers, scoreHeadline } = await import("@/lib/sources/news");
const { buildSuggestions, sizeFactor, scoreEvidence, conviction, MODEL } = await import("@/lib/scoring");
const { entryBar, splitFactorSince } = await import("@/lib/prices");
const { refresh, getSignals } = await import("@/lib/collector");
import type { Evidence } from "@/lib/types";

const now = Date.now();
const base = (o: Partial<Evidence>): Evidence => ({
  id: Math.random().toString(36),
  kind: "insider_buy",
  ticker: "XYZ",
  company: "XYZ Corp",
  actor: "A",
  eventAt: now,
  actionableAt: now,
  sourceLabel: "test",
  url: "",
  title: "",
  tags: [],
  ...o,
});

describe("SEC parsing", () => {
  it("parses the latest-filings Atom feed", async () => {
    const rows = parseCurrentAtom((await fixtureFor(currentFeedUrl("4")))!);
    expect(rows.length).toBeGreaterThan(10);
    const r = rows.find((x) => x.role === "Issuer")!;
    expect(r.accession).toMatch(/^\d{10}-\d{2}-\d{6}$/);
    expect(r.cik).not.toMatch(/^0/);
    expect(r.indexUrl).toContain("/Archives/edgar/data/");
  });

  it("reads open-market purchases from Form 4 and ignores grants", async () => {
    const buy = parseForm4((await fixtureFor("https://www.sec.gov/Archives/edgar/data/50863/000095017026100001/form4.xml"))!)!;
    expect(buy.ticker).toBe("INTC");
    expect(buy.buys).toHaveLength(1);
    expect(buy.sells).toHaveLength(0);
    expect(buy.roleWeight).toBe(1.5);
    expect(buy.owner).toBe("Jordan Avery");

    const grant = parseForm4((await fixtureFor("https://www.sec.gov/Archives/edgar/data/320193/000095017026100014/form4.xml"))!)!;
    expect(grant.buys).toHaveLength(0);
    expect(grant.sells).toHaveLength(0);
  });

  it("flags 10b5-1 planned sales", async () => {
    const f = parseForm4((await fixtureFor("https://www.sec.gov/Archives/edgar/data/1535527/000095017026100013/form4.xml"))!)!;
    expect(f.planned).toBe(true);
    expect(f.sells).toHaveLength(1);
  });

  it("drops filings whose issuer is not a known listed ticker", async () => {
    const tickers = await getTickerMaster();
    const f = parseForm4((await fixtureFor("https://www.sec.gov/Archives/edgar/data/50863/000095017026100001/form4.xml"))!)!;
    expect(form4Evidence({ ...f, ticker: "ZZZZ", issuerCik: "1" }, "acc", now, "", tickers)).toEqual([]);
  });

  it("tidies EDGAR names", () => {
    expect(tidyName("SMITH JOHN A")).toBe("John A Smith");
    expect(tidyName("Halverson Capital LP")).toBe("Halverson Capital LP");
  });
});

describe("Congress", () => {
  it("parses disclosed amount ranges", () => {
    expect(parseAmountRange("$1,001 - $15,000")).toEqual([1001, 15000]);
    expect(parseAmountRange("$50,000,001 +")).toEqual([50000001, 100000002]);
    expect(parseAmountRange("")).toBeUndefined();
  });

  it("dates evidence at disclosure, not trade date, and skips non-stock assets", async () => {
    const tickers = await getTickerMaster();
    const ev = congressEvidence(
      [
        { symbol: "BA", type: "Purchase", transactionDate: "2026-01-01", disclosureDate: "2026-02-10", amount: "$15,001 - $50,000", firstName: "A", lastName: "B", assetType: "Stock" },
        { symbol: "BA", type: "Purchase", transactionDate: "2026-01-01", disclosureDate: "2026-02-10", amount: "$15,001 - $50,000", assetType: "Corporate Bond" },
        { symbol: "BA", type: "Exchange", transactionDate: "2026-01-01", disclosureDate: "2026-02-10", assetType: "Stock" },
      ],
      "House",
      tickers,
    );
    expect(ev).toHaveLength(1);
    expect(new Date(ev[0].actionableAt).toISOString().slice(0, 10)).toBe("2026-02-10");
    expect(ev[0].title).toContain("disclosed 40d later");
  });
});

describe("News", () => {
  it("only accepts explicit, valid tickers", async () => {
    const t = await getTickerMaster();
    expect(extractTickers("CEO says IPO market is back, AI is huge", t)).toEqual([]);
    expect(extractTickers("Intel (NASDAQ: INTC) raises guidance", t)).toEqual(["INTC"]);
    expect(extractTickers("$FAKE soars", t)).toEqual([]);
  });

  it("matches catalysts on word boundaries", () => {
    expect(scoreHeadline("Company raises guidance").points).toBeGreaterThan(0);
    expect(scoreHeadline("Tipoff from a recalled employee").points).toBe(0); // no "recall" substring hit
    expect(scoreHeadline("Automaker issues recall").points).toBeLessThan(0);
  });
});

describe("Scoring model", () => {
  it("size factor grows with dollars and is bounded", () => {
    expect(sizeFactor(10_000)).toBeCloseTo(0.3);
    expect(sizeFactor(10_000_000)).toBeCloseTo(1.0);
    expect(sizeFactor(1e12)).toBe(1.2);
    expect(sizeFactor(undefined)).toBe(0.5);
  });

  it("decays by half-life from when the public could know", () => {
    const fresh = scoreEvidence(base({ valueUsd: 1e6, actorRole: "Director" }), now);
    const old = scoreEvidence(base({ valueUsd: 1e6, actorRole: "Director", actionableAt: now - MODEL.halfLifeDays.insider_buy * 86_400_000 }), now);
    expect(old.points).toBeCloseTo(fresh.points / 2, 1);
  });

  it("never suggests a stock on news alone", () => {
    const s = buildSuggestions([base({ kind: "news_positive", headlinePoints: 12 }), base({ kind: "news_positive", headlinePoints: 12, id: "2" })], now);
    expect(s).toEqual([]);
  });

  it("rewards several insiders buying (cluster) over one", () => {
    const one = buildSuggestions([base({ actor: "A", valueUsd: 2e5, actorRole: "Director" })], now)[0];
    const three = buildSuggestions(
      ["A", "B", "C"].map((a, i) => base({ id: String(i), actor: a, valueUsd: 2e5, actorRole: "Director" })),
      now,
    )[0];
    expect(three.conviction).toBeGreaterThan(one.conviction);
    expect(three.reasons[0]).toContain("3 insiders");
  });

  it("caps news so headlines can't outweigh money", () => {
    const withNews = buildSuggestions(
      [base({ valueUsd: 1e5, actorRole: "Director" }), ...Array.from({ length: 10 }, (_, i) => base({ id: "n" + i, kind: "news_positive", headlinePoints: 10 }))],
      now,
    )[0];
    expect(withNews.byKind.news_positive).toBeLessThanOrEqual(MODEL.newsCap.positive);
  });

  it("treats planned (10b5-1) sales as weak", () => {
    const planned = scoreEvidence(base({ kind: "insider_sell", valueUsd: 5e6, planned: true, actorRole: "Director" }), now);
    const discretionary = scoreEvidence(base({ kind: "insider_sell", valueUsd: 5e6, actorRole: "Director" }), now);
    expect(Math.abs(planned.points)).toBeCloseTo(Math.abs(discretionary.points) * MODEL.plannedFactor.sell, 1);
  });

  it("conviction saturates at 100", () => {
    expect(conviction(0)).toBe(0);
    expect(conviction(1e6)).toBe(100);
  });
});

describe("Benchmark timing (no look-ahead)", () => {
  const h = {
    gmtoffset: -18000,
    bars: [
      { date: "2026-03-02", t: Date.parse("2026-03-02T14:30:00Z"), close: 10 },
      { date: "2026-03-03", t: Date.parse("2026-03-03T14:30:00Z"), close: 11 },
    ],
  };
  it("uses the same session close for news before 16:00 New York", () => {
    expect(entryBar(h, Date.parse("2026-03-02T15:00:00Z"))!.date).toBe("2026-03-02"); // 10:00 NY
  });
  it("uses the next session close for filings after the bell", () => {
    expect(entryBar(h, Date.parse("2026-03-02T22:00:00Z"))!.date).toBe("2026-03-03"); // 17:00 NY
  });
  it("returns null when no session has closed since", () => {
    expect(entryBar(h, Date.parse("2026-03-03T22:00:00Z"))).toBeNull();
  });
  it("adjusts live prices for splits after entry", () => {
    expect(splitFactorSince([{ t: 100, ratio: 4 }, { t: 10, ratio: 2 }], 50)).toBe(4);
  });
});

describe("End-to-end on sample data", () => {
  let payload: Awaited<ReturnType<typeof getSignals>>;
  beforeAll(async () => {
    await refresh();
    payload = await getSignals();
  });

  it("ranks the insider cluster buy at the top", () => {
    expect(payload.suggestions[0].ticker).toBe("INTC");
    expect(payload.suggestions[0].direction).toBe("bullish");
  });

  it("flags discretionary insider selling as bearish", () => {
    expect(payload.suggestions.find((s) => s.ticker === "TSLA")?.direction).toBe("bearish");
  });

  it("ignores grants, option exercises and news-only names", () => {
    const tickers = payload.suggestions.map((s) => s.ticker);
    expect(tickers).not.toContain("AAPL");
    expect(tickers).not.toContain("MSFT");
  });

  it("picks up the activist stake and congressional buys", () => {
    expect(payload.suggestions.find((s) => s.ticker === "DIS")?.byKind.activist_stake).toBeGreaterThan(0);
    expect(payload.suggestions.find((s) => s.ticker === "BA")?.byKind.congress_buy).toBeGreaterThan(0);
  });

  it("reports a broken feed instead of hiding it", async () => {
    const { getNewsHealth } = await import("@/lib/collector");
    const h = await getNewsHealth();
    expect(h.find((x) => x.label === "Benzinga")?.ok).toBe(false);
  });

  it("does not re-fetch filings it already parsed", async () => {
    const before = payload.evidenceCount;
    await refresh();
    const after = await getSignals();
    expect(after.evidenceCount).toBe(before);
  });
});
