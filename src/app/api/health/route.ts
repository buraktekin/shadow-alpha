import { getNewsHealth, getSignals, isRefreshing } from "@/lib/collector";

export const dynamic = "force-dynamic";

export async function GET() {
  const s = await getSignals();
  return Response.json({ sources: s.sources, news: await getNewsHealth(), refreshing: isRefreshing(), generatedAt: s.generatedAt });
}
