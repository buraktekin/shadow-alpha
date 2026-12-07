import { scorecard } from "@/lib/trackrecord";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(await scorecard(), { headers: { "Cache-Control": "no-store" } });
}
