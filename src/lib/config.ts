// Runtime configuration. Everything is optional except SEC_USER_AGENT for live SEC data.

export const config = {
  /** SEC requires a descriptive User-Agent with a contact email, or it blocks requests. */
  secUserAgent: process.env.SEC_USER_AGENT?.trim() || "",
  /** Financial Modeling Prep key — enables congressional trades (House + Senate). */
  fmpApiKey: process.env.FMP_API_KEY?.trim() || "",
  /** Finnhub key — optional fallback for live quotes. */
  finnhubApiKey: process.env.FINNHUB_API_KEY?.trim() || "",
  /** Where the JSON store lives. Mount a volume here in Docker so history survives restarts. */
  dataDir: process.env.DATA_DIR?.trim() || ".data",
  /** Minutes between source refreshes. */
  refreshMinutes: Number(process.env.REFRESH_MINUTES || 10),
  /** Use recorded sample data instead of the network (development and tests only). */
  fixtures: process.env.SHADOW_ALPHA_FIXTURES === "1",
  /** Evidence older than this is dropped entirely. */
  windowDays: 60,
};

export const SEC_RATE_PER_SEC = 8; // SEC fair-access limit is 10/s; stay below it.
