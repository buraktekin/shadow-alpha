import { config } from "./config";
import { fixtureFor } from "./fixtures";

export class HttpError extends Error {
  constructor(public status: number, public url: string) {
    super(`HTTP ${status} for ${new URL(url).host}`);
  }
}

interface FetchOpts {
  headers?: Record<string, string>;
  timeoutMs?: number;
  retries?: number;
}

/**
 * fetch() with a timeout and bounded retries on network errors, 429 and 5xx.
 * In fixture mode, answers from recorded files and never touches the network.
 */
export async function fetchText(url: string, opts: FetchOpts = {}): Promise<string> {
  if (config.fixtures) {
    const body = await fixtureFor(url);
    if (body == null) throw new HttpError(404, url);
    return body;
  }
  const { headers = {}, timeoutMs = 10_000, retries = 2 } = opts;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { headers, signal: ctrl.signal, cache: "no-store" });
      if (res.ok) return await res.text();
      lastErr = new HttpError(res.status, url);
      if (res.status !== 429 && res.status < 500) break; // client errors won't fix themselves
    } catch (err) {
      lastErr = err;
    } finally {
      clearTimeout(timer);
    }
    if (attempt < retries) await sleep(500 * 2 ** attempt);
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

export async function fetchJson<T>(url: string, opts: FetchOpts = {}): Promise<T> {
  return JSON.parse(await fetchText(url, opts)) as T;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Run tasks with a concurrency cap and a minimum spacing between starts (rate limit). */
export async function mapLimited<T, R>(
  items: T[],
  limit: number,
  perSecond: number,
  fn: (item: T) => Promise<R>,
): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = new Array(items.length);
  const spacing = config.fixtures ? 0 : 1000 / perSecond;
  let next = 0;
  let lastStart = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      const wait = lastStart + spacing - Date.now();
      lastStart = Math.max(Date.now(), lastStart + spacing);
      if (wait > 0) await sleep(wait);
      try {
        results[i] = { status: "fulfilled", value: await fn(items[i]) };
      } catch (reason) {
        results[i] = { status: "rejected", reason };
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

export function errMsg(err: unknown): string {
  return (err instanceof Error ? err.message : String(err)).slice(0, 160);
}
