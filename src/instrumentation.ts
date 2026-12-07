// Keep data fresh in long-running servers (Docker / `next start`), even with no visitors.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { ensureFresh } = await import("./lib/collector");
  const { config } = await import("./lib/config");
  const tick = () => ensureFresh().catch(() => {});
  setTimeout(tick, 2_000);
  setInterval(tick, Math.max(1, config.refreshMinutes) * 60_000);
}
