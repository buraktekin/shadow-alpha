/**
 * Backfill insider purchases from SEC daily indexes, so a fresh install starts with
 * weeks of history instead of the last few hours.
 *
 *   SEC_USER_AGENT="Your Name you@example.com" npm run backfill -- --days 14
 *
 * Form 4 volume is ~1,000–2,000 filings per business day; at SEC's fair-access rate this
 * takes a few minutes per day of history. Progress is saved, so you can stop and resume.
 */
import { fetchText } from "../src/lib/http";
import { processForm4Filings } from "../src/lib/sources/form4";
import { secHeaders, stripCik, type CurrentFiling } from "../src/lib/sources/sec";
import { loadStore, prune, saveStore } from "../src/lib/store";
import { config } from "../src/lib/config";

const days = Number(process.argv[process.argv.indexOf("--days") + 1]) || 7;
if (!config.secUserAgent) {
  console.error('Set SEC_USER_AGENT="Your Name you@example.com" first (SEC requires it).');
  process.exit(1);
}

function businessDays(n: number): Date[] {
  const out: Date[] = [];
  const d = new Date();
  while (out.length < n) {
    d.setUTCDate(d.getUTCDate() - 1);
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) out.push(new Date(d));
  }
  return out;
}

async function filingsFor(day: Date): Promise<CurrentFiling[]> {
  const y = day.getUTCFullYear();
  const q = Math.floor(day.getUTCMonth() / 3) + 1;
  const ymd = day.toISOString().slice(0, 10).replace(/-/g, "");
  let body: string;
  try {
    body = await fetchText(`https://www.sec.gov/Archives/edgar/daily-index/${y}/QTR${q}/form.${ymd}.idx`, { headers: secHeaders() });
  } catch {
    return []; // market holiday: no index
  }
  const filedAt = Date.parse(`${day.toISOString().slice(0, 10)}T21:00:00Z`); // after the close: conservative
  const out = new Map<string, CurrentFiling>();
  for (const line of body.split("\n")) {
    if (!/^4(\/A)?\s/.test(line)) continue;
    const m = /edgar\/data\/(\d+)\/(\d{10}-\d{2}-\d{6})\.txt\s*$/.exec(line);
    if (!m) continue;
    const [, cik, acc] = m;
    out.set(acc, {
      accession: acc,
      formType: line.startsWith("4/A") ? "4/A" : "4",
      cik: stripCik(cik),
      entityName: "",
      role: "Issuer",
      indexUrl: `https://www.sec.gov/Archives/edgar/data/${cik}/${acc.replace(/-/g, "")}/${acc}-index.htm`,
      updatedAt: filedAt,
    });
  }
  return [...out.values()];
}

const store = await loadStore();
for (const day of businessDays(days)) {
  const all = (await filingsFor(day)).filter((f) => !store.seenFilings[f.accession]);
  console.log(`${day.toISOString().slice(0, 10)}: ${all.length} new Form 4 filings`);
  for (let i = 0; i < all.length; i += 200) {
    const r = await processForm4Filings(all.slice(i, i + 200));
    for (const ev of r.evidence) store.evidence[ev.id] = ev;
    for (const acc of r.parsed) store.seenFilings[acc] = day.getTime();
    await saveStore(store);
    process.stdout.write(`  ${Math.min(i + 200, all.length)}/${all.length} (${r.evidence.length} trades)\n`);
  }
}
prune(store);
await saveStore(store);
console.log("Done. Start the app and it will build suggestions from this history.");
