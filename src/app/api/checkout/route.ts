import { randomBytes } from "node:crypto";
import { ensureDbReady } from "@/db/bootstrap";
import { createPaymentSession, getGatewayConfig, GatewayError, type PaymentSession } from "@/lib/famgateway";
import { buildOrder, OrderBuildError } from "@/lib/order-builder";
import { attachSession, createPendingOrder, getOrderViewByToken, markSessionFailed } from "@/lib/orders";
import { isSameOrigin, jsonError, limited, siteUrl } from "@/lib/security";
import { checkoutSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return jsonError(403, "Request blocked.");
  const rl = await limited(req, "checkout", 10, 60);
  if (rl) return rl;

  const raw = await req.text();
  if (raw.length > 20_000) return jsonError(413, "Request too large.");
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return jsonError(400, "Invalid request.");
  }
  const parsed = checkoutSchema.safeParse(json);
  if (!parsed.success) {
    return jsonError(400, parsed.error.issues[0]?.message ?? "Invalid request.");
  }
  const input = parsed.data;

  // Rebuild the order from the immutable server catalog; client prices/commands do not exist.
  let built;
  try {
    built = buildOrder(input);
  } catch (err) {
    if (err instanceof OrderBuildError) return jsonError(400, err.message);
    throw err;
  }

  const cfg = getGatewayConfig();
  if (cfg.mode === "unconfigured") {
    console.error("[checkout] gateway unavailable:", cfg.reason);
    return jsonError(503, "Checkout is temporarily unavailable. Please try again later.", { code: "checkout_unavailable" });
  }
  // Never create a payment session unless the order can be persisted.
  if (!(await ensureDbReady())) {
    return jsonError(503, "Checkout is temporarily unavailable. Please try again later.", { code: "checkout_unavailable" });
  }

  let result;
  try {
    result = await createPendingOrder(input, built);
  } catch (err) {
    console.error("[checkout] persist failed:", err instanceof Error ? err.message : "unknown");
    return jsonError(503, "Checkout is temporarily unavailable. Please try again later.", { code: "checkout_unavailable" });
  }
  if (result.kind === "conflict") return jsonError(409, "This checkout was already started with different contents. Please refresh and try again.");

  const order = result.order;
  const needsSession = order.paymentStatus === "pending_payment" && !order.providerOrderId;
  if (needsSession) {
    try {
      let session: PaymentSession;
      if (cfg.mode === "mock") {
        session = {
          providerOrderId: `mock_${randomBytes(6).toString("hex")}`,
          payablePaise: order.totalPaise,
          checkoutUrl: null,
          upiIntent: null,
          qrUrl: null,
          expiresAt: new Date(Date.now() + 5 * 60_000),
        };
      } else {
        session = await createPaymentSession(cfg, { publicRef: order.publicRef, totalPaise: order.totalPaise, siteUrl: siteUrl() });
      }
      await attachSession(order.id, session);
    } catch (err) {
      console.error("[checkout] session failed:", err instanceof GatewayError ? err.message : "unknown");
      await markSessionFailed(order.id).catch(() => undefined);
      return jsonError(502, "We couldn't start the UPI payment. You have not been charged. Please try again.");
    }
  }

  const view = await getOrderViewByToken(input.orderToken);
  if (!view) return jsonError(500, "Something went wrong. You have not been charged.");
  return Response.json({ ok: true, order: view }, { headers: { "Cache-Control": "no-store" } });
}
