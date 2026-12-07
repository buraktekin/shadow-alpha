import { promises as fs } from "node:fs";
import path from "node:path";
import { config } from "./config";
import type { Evidence, Snapshot, SourceHealth } from "./types";

/**
 * Tiny JSON-file store. Keeps evidence across refreshes so the 60-day window builds up,
 * remembers which SEC filings were already parsed, and holds forward-test snapshots.
 * If the directory is not writable (e.g. serverless), it silently stays in memory.
 */
export interface StoreData {
  version: 1;
  evidence: Record<string, Evidence>;
  /** SEC accession numbers already fetched and parsed. */
  seenFilings: Record<string, number>;
  snapshots: Snapshot[];
  sources: Record<string, SourceHealth>;
  lastRefreshAt: number;
}

const empty = (): StoreData => ({
  version: 1,
  evidence: {},
  seenFilings: {},
  snapshots: [],
  sources: {},
  lastRefreshAt: 0,
});

let cache: StoreData | null = null;
let writable = true;

function file() {
  return path.join(config.dataDir, config.fixtures ? "store.fixtures.json" : "store.json");
}

export async function loadStore(): Promise<StoreData> {
  if (cache) return cache;
  try {
    const raw = await fs.readFile(file(), "utf8");
    const parsed = JSON.parse(raw) as StoreData;
    cache = parsed.version === 1 ? { ...empty(), ...parsed } : empty();
  } catch {
    cache = empty();
  }
  return cache;
}

export async function saveStore(data: StoreData): Promise<void> {
  cache = data;
  if (!writable) return;
  try {
    await fs.mkdir(config.dataDir, { recursive: true });
    const tmp = file() + ".tmp";
    await fs.writeFile(tmp, JSON.stringify(data));
    await fs.rename(tmp, file());
  } catch {
    writable = false;
  }
}

/** Drop evidence and bookkeeping that fell out of the window. */
export function prune(data: StoreData, now = Date.now()): void {
  const cutoff = now - config.windowDays * 86_400_000;
  for (const [id, ev] of Object.entries(data.evidence)) {
    if (ev.actionableAt < cutoff) delete data.evidence[id];
  }
  for (const [acc, t] of Object.entries(data.seenFilings)) {
    if (t < cutoff) delete data.seenFilings[acc];
  }
  // Keep a year of forward-test snapshots.
  data.snapshots = data.snapshots.filter((s) => s.publishedAt > now - 365 * 86_400_000);
}

export function resetStoreCacheForTests() {
  cache = null;
  writable = true;
}
