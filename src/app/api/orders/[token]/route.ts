import { ensureDbReady } from "@/db/bootstrap";
import { getOrderViewByToken } from "@/lib/orders";
import { jsonError, limited } from "@/lib/security";
import { ORDER_TOKEN_RE } from "@/lib/validation";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Order status lookup protected by an unguessable 256-bit token. Uniform 404 prevents enumeration. */
export async function GET(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const rl = await limited(req, "order-status", 90, 60);
  if (rl) return rl;
  const { token } = await ctx.params;
  if (!ORDER_TOKEN_RE.test(token)) return jsonError(404, "Order not found.");
  if (!(await ensureDbReady())) return jsonError(503, "Status is temporarily unavailable.");
  try {
    const view = await getOrderViewByToken(token);
    if (!view) return jsonError(404, "Order not found.");
    return Response.json({ ok: true, order: view }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[order-status] error:", err instanceof Error ? err.message : "unknown");
    return jsonError(503, "Status is temporarily unavailable.");
  }
}
