import { getQuotes } from "@/lib/prices";

export const dynamic = "force-dynamic";
const SYM = /^[A-Z][A-Z0-9-]{0,9}$/;

export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get("symbols") ?? "";
  const symbols = raw.split(",").map((s) => s.trim().toUpperCase()).filter((s) => SYM.test(s));
  if (!symbols.length) return Response.json({ error: "symbols required" }, { status: 400 });
  return Response.json({ at: Date.now(), quotes: await getQuotes(symbols) }, { headers: { "Cache-Control": "no-store" } });
}
