import { ensureDbReady } from "@/db/bootstrap";
import { getGatewayConfig, verifyWebhookSignature, webhookPayloadSchema } from "@/lib/famgateway";
import { decimalToPaise } from "@/lib/money";
import { applyVerifiedPayment } from "@/lib/orders";
import { jsonError, limited } from "@/lib/security";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: Request) {
  const rl = await limited(req, "webhook", 120, 60);
  if (rl) return rl;

  // The signature is computed over the exact raw body – read it as text, never re-serialise.
  const raw = await req.text();
  if (raw.length > 10_000) return jsonError(413, "Payload too large.");

  const cfg = getGatewayConfig();
  if (cfg.mode !== "live") return jsonError(503, "Webhook receiver is not configured.");

  if (!verifyWebhookSignature(raw, req.headers.get("x-famgateway-signature"), cfg.webhookSecret)) {
    console.error("[webhook] rejected: invalid signature");
    return jsonError(401, "Invalid signature.");
  }

  let payload;
  try {
    const parsed = webhookPayloadSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return jsonError(400, "Invalid payload.");
    payload = parsed.data;
  } catch {
    return jsonError(400, "Invalid payload.");
  }

  // Only confirmed successes are actionable.
  if (payload.status.toLowerCase() !== "success" || (payload.event && payload.event !== "payment.success")) {
    return Response.json({ ok: true, ignored: true });
  }

  const amountPaise = decimalToPaise(payload.amount);
  if (!(await ensureDbReady())) return jsonError(503, "Temporarily unavailable.");

  const eventId = payload.utr || payload.transaction_id || `order:${payload.order_id}`;
  try {
    const res = await applyVerifiedPayment({ providerOrderId: payload.order_id, amountPaise, eventId });
    switch (res.result) {
      case "applied": {
        const { kickDeliveryWorker } = await import("@/lib/delivery");
        kickDeliveryWorker();
        return Response.json({ ok: true });
      }
      case "duplicate":
      case "already_paid":
        return Response.json({ ok: true, duplicate: true });
      case "amount_mismatch":
        console.error("[webhook] amount mismatch for provider order", payload.order_id);
        return jsonError(422, "Amount mismatch.");
      case "unmatched":
        return jsonError(404, "Unknown order.");
    }
  } catch (err) {
    console.error("[webhook] processing error:", err instanceof Error ? err.message : "unknown");
    return jsonError(500, "Processing error.");
  }
}
