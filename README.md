# shadow-alpha

<img width="2880" height="1398" alt="Kapture 2026-12-09 at 00 11 44" src="https://github.com/user-attachments/assets/fc4e0e76-5dc7-4d1a-b693-390dc10dd3c5" />

Follow the money that moves first. shadow-alpha reads public disclosures of **insiders buying their own company's stock**, **members of Congress trading**, and **activists taking stakes**, turns them into ranked stock suggestions, and shows the full path from each disclosure to the pick. A built-in **$1,000 paper test** lets anyone split imaginary money across the picks, lock in real prices, and watch it against the S&P 500 in the following days.

> Research tool, not investment advice. The $1,000 is imaginary.

## What you get

| Page | What it does |
| --- | --- |
| **Money paths** (`/`) | Animated flow map from sources (insiders, Congress, activists, news) into the strongest stocks, ranked suggestions with plain-language reasons, most money in, and money going out. |
| **Stock path** (`/t/NVDA`) | Who acted, then what kind of signal, then the stock, then what happened since it became public (vs S&P 500). Price chart with every signal marked, and every filing linked. |
| **Paper test** (`/paper`) | Pick up to 10 stocks from suggestions or "most money in", split $1,000 equally, by conviction, by dollars disclosed, or by hand. Prices are locked from a live quote. |
| **Tracker** (`/paper/:id`) | Live value (30 s refresh), value-over-time chart vs the same $1,000 in SPY, per-stock returns, and a share link. |
| **Track record** (`/record`) | The platform's own forward test: every suggestion recorded when first published, measured from the next tradable close vs SPY. |
| **How it works** (`/method`) | The full scoring model and its limits. |

## How it stays accurate

- **Only real decisions count.** From Form 4 filings, only open-market purchases (code `P`) and sales (`S`) are used. Grants, option exercises, tax withholding and gifts are ignored. Pre-planned 10b5-1 trades are down-weighted.
- **Tickers are verified.** Issuers are mapped via the SEC CIK→ticker list. News tickers must appear explicitly (`$NVDA`, `(NASDAQ: NVDA)` or a known company name) and exist in that list. Keywords match on word boundaries.
- **News can't create a pick.** A suggestion needs real money (insider, Congress or activist). News is capped.
- **No look-ahead.** Everything is dated by when the public could know (filing or disclosure time, not trade time). Performance starts at the first close after that moment; Congress trades are measured from disclosure, not the trade date (which can be 45 days earlier).
- **Splits are handled.** Paper tests and track-record returns reconcile live prices with split-adjusted history.
- **Failures are shown, not hidden.** Each source reports its status in the UI. Nothing is filled with estimates.

## Run it

```bash
cp .env.example .env.local          # set SEC_USER_AGENT at minimum
npm install
npm run dev                          # http://localhost:3000
```

Fresh installs only see the last few hours of SEC filings. Load history once:

```bash
SEC_USER_AGENT="Your Name you@example.com" npm run backfill -- --days 14
```

Try it without any network or keys (fictional sample data, clearly bannered):

```bash
npm run dev:fixtures
```

### Deploy

The app keeps a small JSON store (filings already parsed, 60 days of evidence, forward-test log), so it needs a **persistent disk**. Docker is the easiest option:

```bash
docker compose up -d --build
```

Serverless hosts (e.g. Vercel) work, but their disk is wiped between runs, so the track record and history reset.

## Data sources

| Source | Used for | Key |
| --- | --- | --- |
| SEC EDGAR: latest Form 4, Schedule 13D, daily indexes, company tickers | Insider trades, activist stakes, ticker mapping | `SEC_USER_AGENT` (name + email) |
| Financial Modeling Prep `senate-latest` / `house-latest` | Congressional trades (STOCK Act) | `FMP_API_KEY` |
| Yahoo Finance chart API (fallbacks: Finnhub quotes, Stooq history) | Live quotes and daily history | optional `FINNHUB_API_KEY` |
| CNBC, MarketWatch, Yahoo Finance, NYT, Benzinga, PR Newswire, GlobeNewswire RSS | News catalysts | none |

## Development

```bash
npm test          # parsers, scoring model, timing rules, end-to-end on sample data
npm run typecheck
```

Code map: `src/lib/sources/*` (collectors), `src/lib/scoring.ts` (the model), `src/lib/collector.ts` (refresh, store, snapshots), `src/lib/prices.ts` + `market.ts` (quotes, history, entry timing), `src/lib/trackrecord.ts`, `src/lib/portfolio.ts` (paper tests), `src/components/Flow.tsx` (animated money paths).
