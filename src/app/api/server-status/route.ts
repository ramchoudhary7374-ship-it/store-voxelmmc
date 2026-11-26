import { fetchServerStatus } from "@/lib/public-data";
import { limited } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const rl = await limited(req, "server-status", 60, 60);
  if (rl) return rl;
  const status = await fetchServerStatus();
  return Response.json(status, { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" } });
}
