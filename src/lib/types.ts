// Domain types shared by the server data layer and the UI.

export type EvidenceKind =
  | "insider_buy"
  | "insider_sell"
  | "congress_buy"
  | "congress_sell"
  | "activist_stake"
  | "news_positive"
  | "news_negative";

export type SourceId = "sec-form4" | "sec-13d" | "congress" | "news" | "sec-tickers" | "prices";

/** One verifiable fact that points money towards (or away from) a stock. */
export interface Evidence {
  id: string;
  kind: EvidenceKind;
  ticker: string;
  company: string;
  /** Who acted: an insider, a member of Congress, an activist fund, or a news outlet. */
  actor: string;
  actorRole?: string;
  /** Dollar value when known exactly (insiders: shares × price). */
  valueUsd?: number;
  /** Dollar range when only a range is disclosed (Congress). */
  valueRange?: [number, number];
  shares?: number;
  pricePerShare?: number;
  /** When the trade or event happened (ms). */
  eventAt: number;
  /** When the public could first know about it (filing / disclosure / publication, ms). */
  actionableAt: number;
  /** Planned trade under a Rule 10b5-1 plan (weaker signal). */
  planned?: boolean;
  /** Amendment or follow-up filing (weaker signal). */
  amendment?: boolean;
  sourceLabel: string;
  url: string;
  title: string;
  /** Matched catalyst labels for news, transaction codes for filings. */
  tags: string[];
  /** News only: signed keyword points of the headline. */
  headlinePoints?: number;
}

export interface ScoredEvidence extends Evidence {
  /** Signed contribution to the ticker's net score after size, role and recency factors. */
  points: number;
  /** Recency factor 0..1 applied to `points`. */
  decay: number;
}

export type Direction = "bullish" | "bearish";

export interface Suggestion {
  ticker: string;
  company: string;
  direction: Direction;
  /** 0–100, saturating transform of |netScore|. */
  conviction: number;
  netScore: number;
  evidence: ScoredEvidence[];
  /** Signed points by evidence kind, for the path diagram. */
  byKind: Partial<Record<EvidenceKind, number>>;
  /** Dollars disclosed going in (insiders exact, Congress midpoint of range). */
  dollarsIn: number;
  dollarsOut: number;
  /** Earliest moment the strongest (hard) evidence became public. */
  firstActionableAt: number;
  lastActionableAt: number;
  distinctKinds: number;
  reasons: string[];
}

export interface SourceHealth {
  id: SourceId | string;
  label: string;
  ok: boolean;
  enabled: boolean;
  lastRunAt?: number;
  itemCount?: number;
  error?: string;
  note?: string;
}

export interface Quote {
  symbol: string;
  price: number;
  previousClose: number | null;
  currency: string;
  /** Exchange timestamp of `price` (ms). */
  time: number;
  marketOpen: boolean;
  provider: string;
}

export interface DailyBar {
  /** Session date in exchange time, YYYY-MM-DD. */
  date: string;
  /** Unix ms of the bar. */
  t: number;
  close: number;
}

export interface Split {
  t: number;
  ratio: number; // numerator / denominator, e.g. 4 for a 4-for-1 split
}

export interface History {
  symbol: string;
  bars: DailyBar[];
  splits: Split[];
  provider: string;
}

/** A suggestion as first published by this instance — used for the honest forward test. */
export interface Snapshot {
  ticker: string;
  direction: Direction;
  conviction: number;
  publishedAt: number;
}

export interface SignalsPayload {
  generatedAt: number;
  fixtures: boolean;
  suggestions: Suggestion[];
  /** Tickers ranked by dollars disclosed going in. */
  mostBought: { ticker: string; company: string; dollarsIn: number; buyers: number }[];
  sources: SourceHealth[];
  evidenceCount: number;
  windowDays: number;
}
