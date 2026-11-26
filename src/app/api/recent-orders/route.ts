import { ensureDbReady } from "@/db/bootstrap";
import { getRecentOrders } from "@/lib/public-data";
import { jsonError, limited } from "@/lib/security";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: Request) {
  const rl = await limited(req, "recent-orders", 60, 60);
  if (rl) return rl;
  try {
    if (!(await ensureDbReady())) return jsonError(503, "Recent purchases are unavailable right now.");
    const items = await getRecentOrders(10);
    return Response.json({ ok: true, items }, { headers: { "Cache-Control": "public, s-maxage=15, stale-while-revalidate=30" } });
  } catch (err) {
    console.error("[recent-orders] error:", err instanceof Error ? err.message : "unknown");
    return jsonError(503, "Recent purchases are unavailable right now.");
  }
}
