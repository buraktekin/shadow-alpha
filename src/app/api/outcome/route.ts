import { outcome } from "@/lib/trackrecord";
import { errMsg } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const ticker = (p.get("ticker") ?? "").toUpperCase();
  const since = Number(p.get("since"));
  const direction = p.get("direction") === "bearish" ? "bearish" : "bullish";
  if (!/^[A-Z][A-Z0-9-]{0,9}$/.test(ticker) || !Number.isFinite(since)) return Response.json({ error: "bad params" }, { status: 400 });
  try {
    return Response.json({ outcome: await outcome(ticker, direction, since) });
  } catch (err) {
    return Response.json({ error: errMsg(err) }, { status: 502 });
  }
}
