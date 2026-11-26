import { ensureDbReady } from "@/db/bootstrap";
import { getTopSupporters } from "@/lib/public-data";
import { jsonError, limited } from "@/lib/security";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: Request) {
  const rl = await limited(req, "top-supporters", 60, 60);
  if (rl) return rl;
  try {
    if (!(await ensureDbReady())) return jsonError(503, "Supporters are unavailable right now.");
    const supporters = await getTopSupporters();
    return Response.json({ ok: true, supporters }, { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" } });
  } catch (err) {
    console.error("[top-supporters] error:", err instanceof Error ? err.message : "unknown");
    return jsonError(503, "Supporters are unavailable right now.");
  }
}
