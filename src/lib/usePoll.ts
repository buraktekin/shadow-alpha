"use client";

import { useEffect, useRef, useState } from "react";

/** Fetch JSON now and every `ms` while the tab is visible. */
export function usePoll<T>(url: string | null, ms: number): { data: T | null; error: string | null; at: number } {
  const [state, setState] = useState<{ data: T | null; error: string | null; at: number }>({ data: null, error: null, at: 0 });
  const urlRef = useRef(url);
  urlRef.current = url;
  useEffect(() => {
    if (!url) return;
    let alive = true;
    const load = async () => {
      if (document.visibilityState === "hidden") return;
      try {
        const res = await fetch(url, { cache: "no-store" });
        const body = await res.json();
        if (!res.ok) throw new Error(body?.error ?? `HTTP ${res.status}`);
        if (alive && urlRef.current === url) setState({ data: body as T, error: null, at: Date.now() });
      } catch (err) {
        if (alive) setState((s) => ({ ...s, error: err instanceof Error ? err.message : String(err) }));
      }
    };
    load();
    const id = ms > 0 ? setInterval(load, ms) : undefined;
    const onVis = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      alive = false;
      if (id) clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [url, ms]);
  return state;
}
