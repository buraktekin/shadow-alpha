// Client-safe formatting helpers.

export function usd(n: number, digits = 2): string {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function compactUsd(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${Math.round(n / 1e3)}K`;
  return `$${Math.round(n)}`;
}

export function pct(n: number, digits = 1): string {
  const s = (n * 100).toFixed(digits);
  return `${n > 0 ? "+" : ""}${s}%`;
}

export function ago(t: number, now = Date.now()): string {
  const s = Math.max(0, (now - t) / 1000);
  if (s < 90) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400 * 1.5) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} days ago`;
}

export function day(t: number): string {
  return new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export const KIND_META = {
  insider_buy: { label: "Insider buys", short: "Insider buy", color: "var(--color-insider)", hex: "#0e8c7e" },
  insider_sell: { label: "Insider sales", short: "Insider sale", color: "var(--color-down)", hex: "#c2362b" },
  congress_buy: { label: "Congress buys", short: "Congress buy", color: "var(--color-congress)", hex: "#c7840a" },
  congress_sell: { label: "Congress sales", short: "Congress sale", color: "var(--color-down)", hex: "#c2362b" },
  activist_stake: { label: "Activist stakes", short: "Activist stake", color: "var(--color-activist)", hex: "#6a4fd6" },
  news_positive: { label: "Positive news", short: "News", color: "var(--color-news)", hex: "#4f79b5" },
  news_negative: { label: "Negative news", short: "News", color: "var(--color-down)", hex: "#c2362b" },
} as const;
