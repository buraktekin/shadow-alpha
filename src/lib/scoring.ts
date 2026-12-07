import type { Evidence, EvidenceKind, ScoredEvidence, Suggestion } from "./types";

/**
 * The scoring model, in one place so it can be read, tested and shown to users (/method).
 *
 *   points = base(kind) × role × size × modifiers × decay
 *
 * - base:     how meaningful the kind of action is (an insider buying with their own money
 *             beats an insider selling, which happens for many non-signal reasons).
 * - role:     CEO/CFO/Chair 1.5 · other officers 1.2 · directors 1.0 · 10% owners 0.8.
 * - size:     log-scaled dollars: $10k → 0.30, $100k → 0.53, $1M → 0.77, $10M → 1.0 (cap 1.2).
 * - modifiers: pre-planned 10b5-1 trades and amendments count for less.
 * - decay:    half-life per kind, from the moment the public could know (not the trade date).
 *
 * News never creates a suggestion. A suggestion needs "hard" evidence: real money from
 * insiders, members of Congress, or an activist.
 */

export const MODEL = {
  base: {
    insider_buy: 30,
    insider_sell: -8,
    congress_buy: 18,
    congress_sell: -6,
    activist_stake: 28,
    news_positive: 0.8, // multiplier on headline points
    news_negative: 0.8,
  } satisfies Record<EvidenceKind, number>,
  halfLifeDays: {
    insider_buy: 14,
    insider_sell: 14,
    congress_buy: 21,
    congress_sell: 21,
    activist_stake: 21,
    news_positive: 3,
    news_negative: 3,
  } satisfies Record<EvidenceKind, number>,
  plannedFactor: { buy: 0.5, sell: 0.25 },
  amendmentFactor: 0.4,
  newsCap: { positive: 12, negative: -15 },
  clusterBonus: { 2: 1.3, 3: 1.5 } as Record<number, number>,
  confirmationBonus: 1.25,
  convictionScale: 40,
  minConviction: 20,
};

const HARD_BULL: EvidenceKind[] = ["insider_buy", "congress_buy", "activist_stake"];
const HARD_BEAR: EvidenceKind[] = ["insider_sell", "congress_sell"];

export function sizeFactor(usd: number | undefined): number {
  if (!usd || usd <= 0) return 0.5;
  const f = 0.3 + (0.7 * Math.log10(usd / 10_000)) / 3;
  return Math.min(1.2, Math.max(0.3, f));
}

export function dollars(ev: Evidence): number {
  if (ev.valueUsd) return ev.valueUsd;
  if (ev.valueRange) return (ev.valueRange[0] + ev.valueRange[1]) / 2;
  return 0;
}

const ROLE_WEIGHT = (role = ""): number => {
  const r = role.toLowerCase();
  if (/chief executive|\bceo\b|chief financial|\bcfo\b|chair|president|c-suite/.test(r)) return 1.5;
  if (/director/.test(r)) return 1.0;
  if (/10% owner/.test(r)) return 0.8;
  if (r) return 1.2;
  return 1.0;
};

export function scoreEvidence(ev: Evidence, now: number): ScoredEvidence {
  const ageDays = Math.max(0, (now - ev.actionableAt) / 86_400_000);
  const decay = Math.pow(0.5, ageDays / MODEL.halfLifeDays[ev.kind]);
  let pts: number;
  switch (ev.kind) {
    case "insider_buy":
    case "insider_sell": {
      const planned = ev.planned ? (ev.kind === "insider_buy" ? MODEL.plannedFactor.buy : MODEL.plannedFactor.sell) : 1;
      pts = MODEL.base[ev.kind] * ROLE_WEIGHT(ev.actorRole) * sizeFactor(dollars(ev)) * planned;
      break;
    }
    case "congress_buy":
    case "congress_sell":
      pts = MODEL.base[ev.kind] * sizeFactor(dollars(ev));
      break;
    case "activist_stake":
      pts = MODEL.base.activist_stake;
      break;
    default:
      pts = (ev.headlinePoints ?? 0) * MODEL.base[ev.kind];
  }
  if (ev.amendment) pts *= MODEL.amendmentFactor;
  return { ...ev, points: round(pts * decay), decay: round(decay, 3) };
}

const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

export function conviction(net: number): number {
  return Math.round(100 * (1 - Math.exp(-Math.abs(net) / MODEL.convictionScale)));
}

export function buildSuggestions(all: Evidence[], now = Date.now()): Suggestion[] {
  const byTicker = new Map<string, Evidence[]>();
  for (const ev of all) {
    if (!ev.ticker) continue;
    const list = byTicker.get(ev.ticker) ?? [];
    list.push(ev);
    byTicker.set(ev.ticker, list);
  }

  const out: Suggestion[] = [];
  for (const [ticker, list] of byTicker) {
    const scored = list.map((e) => scoreEvidence(e, now));

    // Cap news so a burst of headlines can't outweigh real money.
    let newsPos = 0;
    let newsNeg = 0;
    for (const s of scored.sort((a, b) => Math.abs(b.points) - Math.abs(a.points))) {
      if (s.kind === "news_positive") {
        const room = Math.max(0, MODEL.newsCap.positive - newsPos);
        s.points = round(Math.min(s.points, room));
        newsPos += s.points;
      } else if (s.kind === "news_negative") {
        const room = Math.min(0, MODEL.newsCap.negative - newsNeg);
        s.points = round(Math.max(s.points, room));
        newsNeg += s.points;
      }
    }

    // Cluster buying: several different insiders buying is much stronger than one.
    const buyers = new Set(scored.filter((s) => s.kind === "insider_buy").map((s) => s.actor));
    const cluster = MODEL.clusterBonus[Math.min(buyers.size, 3)] ?? 1;
    if (cluster > 1) for (const s of scored) if (s.kind === "insider_buy") s.points = round(s.points * cluster);

    const hardBullKinds = new Set(scored.filter((s) => HARD_BULL.includes(s.kind) && s.points > 0).map((s) => s.kind));
    const hardBear = scored.filter((s) => HARD_BEAR.includes(s.kind) && s.points < 0);

    let net = scored.reduce((s, e) => s + e.points, 0);
    if (hardBullKinds.size >= 2 && net > 0) net *= MODEL.confirmationBonus;
    net = round(net);

    const direction = net >= 0 ? "bullish" : "bearish";
    if (direction === "bullish" && hardBullKinds.size === 0) continue;
    if (direction === "bearish" && hardBear.length === 0) continue;
    const conv = conviction(net);
    if (conv < MODEL.minConviction) continue;

    const byKind: Suggestion["byKind"] = {};
    for (const s of scored) byKind[s.kind] = round((byKind[s.kind] ?? 0) + s.points);

    const hard = scored.filter((s) => (direction === "bullish" ? HARD_BULL : HARD_BEAR).includes(s.kind));
    const ins = scored.filter((s) => s.kind === "insider_buy");
    const outs = scored.filter((s) => s.kind === "insider_sell" || s.kind === "congress_sell");
    const buys = scored.filter((s) => s.kind === "insider_buy" || s.kind === "congress_buy");

    out.push({
      ticker,
      company: pickCompany(scored),
      direction,
      conviction: conv,
      netScore: net,
      evidence: scored.sort((a, b) => b.actionableAt - a.actionableAt),
      byKind,
      dollarsIn: Math.round(buys.reduce((s, e) => s + dollars(e), 0)),
      dollarsOut: Math.round(outs.reduce((s, e) => s + dollars(e), 0)),
      firstActionableAt: Math.min(...hard.map((s) => s.actionableAt)),
      lastActionableAt: Math.max(...scored.map((s) => s.actionableAt)),
      distinctKinds: new Set(scored.map((s) => s.kind)).size,
      reasons: reasons(scored, ins, buyers.size, direction),
    });
  }
  return out.sort((a, b) => b.conviction - a.conviction || b.dollarsIn - a.dollarsIn);
}

function pickCompany(list: Evidence[]): string {
  // Prefer names from SEC filings over news-derived ones.
  return (list.find((e) => e.kind.startsWith("insider") || e.kind === "activist_stake") ?? list[0]).company;
}

export function money(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${Math.round(n / 1e3)}K`;
  return `$${Math.round(n)}`;
}

function reasons(scored: ScoredEvidence[], ins: ScoredEvidence[], insiderBuyers: number, dir: "bullish" | "bearish"): string[] {
  const r: string[] = [];
  if (dir === "bullish") {
    if (ins.length) {
      const total = ins.reduce((s, e) => s + dollars(e), 0);
      const top = [...ins].sort((a, b) => ROLE_WEIGHT(b.actorRole) - ROLE_WEIGHT(a.actorRole))[0];
      r.push(
        insiderBuyers > 1
          ? `${insiderBuyers} insiders bought ${money(total)} with their own money`
          : `${top.actorRole ?? "An insider"} bought ${money(total)} with their own money`,
      );
    }
    const cg = scored.filter((s) => s.kind === "congress_buy");
    if (cg.length) {
      const members = new Set(cg.map((s) => s.actor)).size;
      r.push(`${members} member${members > 1 ? "s" : ""} of Congress disclosed buying (~${money(cg.reduce((s, e) => s + dollars(e), 0))})`);
    }
    const act = scored.find((s) => s.kind === "activist_stake");
    if (act) r.push(`${act.actor} took an activist stake`);
    const news = [...new Set(scored.filter((s) => s.kind === "news_positive").flatMap((s) => s.tags))].slice(0, 2);
    if (news.length) r.push(`News: ${news.join(", ").toLowerCase()}`);
  } else {
    const sells = scored.filter((s) => s.kind === "insider_sell" && !s.planned);
    const n = new Set(sells.map((s) => s.actor)).size;
    if (sells.length) r.push(`${n} insider${n > 1 ? "s" : ""} sold ${money(sells.reduce((s, e) => s + dollars(e), 0))} outside pre-set plans`);
    const cg = scored.filter((s) => s.kind === "congress_sell");
    const m = new Set(cg.map((s) => s.actor)).size;
    if (cg.length) r.push(`${m} member${m > 1 ? "s" : ""} of Congress disclosed selling`);
    const news = [...new Set(scored.filter((s) => s.kind === "news_negative").flatMap((s) => s.tags))].slice(0, 2);
    if (news.length) r.push(`News: ${news.join(", ").toLowerCase()}`);
  }
  return r;
}

export function mostBought(all: Evidence[], limit = 15) {
  const agg = new Map<string, { ticker: string; company: string; dollarsIn: number; actors: Set<string> }>();
  for (const ev of all) {
    if (ev.kind !== "insider_buy" && ev.kind !== "congress_buy") continue;
    const a = agg.get(ev.ticker) ?? { ticker: ev.ticker, company: ev.company, dollarsIn: 0, actors: new Set<string>() };
    a.dollarsIn += dollars(ev);
    a.actors.add(ev.actor);
    agg.set(ev.ticker, a);
  }
  return [...agg.values()]
    .map(({ actors, ...a }) => ({ ...a, dollarsIn: Math.round(a.dollarsIn), buyers: actors.size }))
    .sort((a, b) => b.dollarsIn - a.dollarsIn)
    .slice(0, limit);
}
