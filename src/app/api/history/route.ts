import { getHistory } from "@/lib/prices";
import { errMsg } from "@/lib/http";

export const dynamic = "force-dynamic";
const RANGES = ["3mo", "6mo", "1y", "2y"] as const;

export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const symbol = (p.get("symbol") ?? "").toUpperCase();
  const range = (RANGES as readonly string[]).includes(p.get("range") ?? "") ? (p.get("range") as (typeof RANGES)[number]) : "6mo";
  if (!/^[A-Z][A-Z0-9-]{0,9}$/.test(symbol)) return Response.json({ error: "bad symbol" }, { status: 400 });
  try {
    const h = await getHistory(symbol, range);
    return Response.json(h, { headers: { "Cache-Control": "public, max-age=300" } });
  } catch (err) {
    return Response.json({ error: errMsg(err) }, { status: 502 });
  }
}
