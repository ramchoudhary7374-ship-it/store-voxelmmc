import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { ensureDbReady } from "@/db/bootstrap";
import { orders } from "@/db/schema";
import { getGatewayConfig } from "@/lib/famgateway";
import { applyVerifiedPayment, hashToken } from "@/lib/orders";
import { isSameOrigin, jsonError } from "@/lib/security";
import { ORDER_TOKEN_RE } from "@/lib/validation";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** TEST ONLY: exists solely when PAYMENTS_MOCK=true outside production. Otherwise a plain 404. */
export async function POST(req: Request) {
  if (getGatewayConfig().mode !== "mock") return jsonError(404, "Not found.");
  if (!isSameOrigin(req)) return jsonError(403, "Request blocked.");
  const parsed = z.object({ orderToken: z.string().regex(ORDER_TOKEN_RE) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Invalid request.");
  if (!(await ensureDbReady())) return jsonError(503, "Database unavailable.");
  const [order] = await db.select().from(orders).where(eq(orders.tokenHash, hashToken(parsed.data.orderToken))).limit(1);
  if (!order?.providerOrderId?.startsWith("mock_")) return jsonError(404, "Not found.");
  await applyVerifiedPayment({ providerOrderId: order.providerOrderId, amountPaise: order.totalPaise, eventId: `mock:${order.id}` });
  const { kickDeliveryWorker } = await import("@/lib/delivery");
  kickDeliveryWorker();
  return Response.json({ ok: true });
}
