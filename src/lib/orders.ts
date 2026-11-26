import { createHash, randomBytes } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { deliveryJobs, orderItems, orders, paymentEvents } from "@/db/schema";
import type { BuiltOrder } from "./order-builder";
import type { PaymentSession } from "./famgateway";
import { getGatewayConfig, verifyOrder } from "./famgateway";
import type { CheckoutInput } from "./validation";

export type OrderRow = typeof orders.$inferSelect;

export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function newPublicRef(): string {
  return `VMMC-${randomBytes(4).toString("hex").toUpperCase()}`;
}

/** Stable hash of the *validated* request so a replayed idempotency token can't change the order. */
export function requestHash(input: CheckoutInput): string {
  const canonical = {
    e: input.edition,
    p: input.playerName?.trim() ?? null,
    i: [...input.items]
      .map((x) => `${x.productId}|${x.variantId ?? ""}|${x.quantity}`)
      .sort(),
    d: input.donationInr ?? null,
    n: input.supporterNote ?? null,
    c: input.publicDisplay,
  };
  return createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
}

export type CreateOrderResult =
  | { kind: "created" | "existing"; order: OrderRow }
  | { kind: "conflict" };

/** Persists an idempotent pending order + immutable snapshots. Runs BEFORE any payment session exists. */
export async function createPendingOrder(input: CheckoutInput, built: BuiltOrder): Promise<CreateOrderResult> {
  const tokenHash = hashToken(input.orderToken);
  const reqHash = requestHash(input);

  return db.transaction(async (tx) => {
    const inserted = await tx
      .insert(orders)
      .values({
        publicRef: newPublicRef(),
        tokenHash,
        requestHash: reqHash,
        currency: "INR",
        totalPaise: built.totalPaise,
        playerName: built.playerName,
        edition: built.playerName ? input.edition : null,
        supporterNote: input.supporterNote ?? null,
        publicDisplayConsent: input.publicDisplay,
        snapshot: {
          currency: "INR",
          totalPaise: built.totalPaise,
          items: built.items.map((i) => ({
            productId: i.productId,
            variantId: i.variantId,
            name: i.name,
            unitPricePaise: i.unitPricePaise,
            quantity: i.quantity,
          })),
        },
      })
      .onConflictDoNothing({ target: orders.tokenHash })
      .returning();

    if (inserted.length === 0) {
      const [existing] = await tx.select().from(orders).where(eq(orders.tokenHash, tokenHash)).limit(1);
      if (!existing || existing.requestHash !== reqHash) return { kind: "conflict" } as const;
      return { kind: "existing", order: existing } as const;
    }

    const order = inserted[0];
    await tx.insert(orderItems).values(
      built.items.map((i) => ({
        orderId: order.id,
        productId: i.productId,
        variantId: i.variantId,
        productName: i.name,
        serverId: i.serverId,
        unitPricePaise: i.unitPricePaise,
        quantity: i.quantity,
        snapshot: { itemName: i.itemName, command: i.command, broadcast: i.broadcast, serverId: i.serverId },
      })),
    );
    return { kind: "created", order } as const;
  });
}

export async function attachSession(orderId: string, s: PaymentSession): Promise<OrderRow> {
  const [row] = await db
    .update(orders)
    .set({
      providerOrderId: s.providerOrderId,
      payablePaise: s.payablePaise,
      checkoutUrl: s.checkoutUrl,
      upiIntent: s.upiIntent,
      qrUrl: s.qrUrl,
      sessionExpiresAt: s.expiresAt,
    })
    .where(and(eq(orders.id, orderId), eq(orders.paymentStatus, "pending_payment")))
    .returning();
  return row;
}

export async function markSessionFailed(orderId: string): Promise<void> {
  await db
    .update(orders)
    .set({ paymentStatus: "session_failed" })
    .where(and(eq(orders.id, orderId), eq(orders.paymentStatus, "pending_payment"), sql`${orders.providerOrderId} is null`));
}

export type ApplyPaymentResult =
  | { result: "applied"; orderId: string }
  | { result: "duplicate" | "already_paid" }
  | { result: "amount_mismatch" }
  | { result: "unmatched" };

/**
 * The ONLY place an order becomes paid, and the ONLY place delivery jobs are created.
 * Callers must have verified the payment (HMAC-verified webhook or authenticated
 * server-to-server verify-order). Idempotent per (provider, eventId).
 */
export async function applyVerifiedPayment(args: {
  providerOrderId: string;
  amountPaise: number | null;
  eventId: string;
  provider?: string;
}): Promise<ApplyPaymentResult> {
  const provider = args.provider ?? "famgateway";
  return db.transaction(async (tx) => {
    const [order] = await tx
      .select()
      .from(orders)
      .where(and(eq(orders.provider, provider), eq(orders.providerOrderId, args.providerOrderId)))
      .for("update")
      .limit(1);
    if (!order) return { result: "unmatched" } as const;

    const record = async (outcome: string) => {
      const rows = await tx
        .insert(paymentEvents)
        .values({
          provider,
          eventId: args.eventId,
          orderId: order.id,
          providerOrderId: args.providerOrderId,
          amountPaise: args.amountPaise,
          outcome,
        })
        .onConflictDoNothing()
        .returning({ id: paymentEvents.id });
      return rows.length > 0;
    };

    const amountOk =
      args.amountPaise !== null && (args.amountPaise === order.totalPaise || args.amountPaise === order.payablePaise);
    if (!amountOk) {
      await record("amount_mismatch");
      return { result: "amount_mismatch" } as const;
    }
    if (order.paymentStatus === "paid" || order.paymentStatus === "refunded") {
      await record("duplicate");
      return { result: "already_paid" } as const;
    }
    if (!(await record("applied"))) return { result: "duplicate" } as const;

    const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, order.id));
    const jobs: (typeof deliveryJobs.$inferInsert)[] = [];
    for (const item of items) {
      const snap = item.snapshot as { command: string | null; broadcast: string | null; serverId: string | null };
      if (!snap.command || !snap.broadcast || !snap.serverId) continue;
      for (let u = 0; u < item.quantity; u++) {
        jobs.push({
          orderId: order.id,
          orderItemId: item.id,
          unitIndex: u,
          serverId: snap.serverId,
          command: snap.command,
          broadcast: snap.broadcast,
        });
      }
    }
    if (jobs.length > 0) {
      await tx.insert(deliveryJobs).values(jobs).onConflictDoNothing({ target: [deliveryJobs.orderItemId, deliveryJobs.unitIndex] });
    }
    await tx
      .update(orders)
      .set({
        paymentStatus: "paid",
        paidAt: new Date(),
        fulfillmentStatus: jobs.length > 0 ? "queued" : "not_required",
      })
      .where(eq(orders.id, order.id));
    return { result: "applied", orderId: order.id } as const;
  });
}

// ---------------------------------------------------------------- status view

export type Phase = "awaiting_payment" | "expired" | "delivering" | "success" | "delivery_issue" | "failed";

export interface OrderView {
  ref: string;
  phase: Phase;
  paymentStatus: string;
  fulfillmentStatus: string;
  totalPaise: number;
  payablePaise: number | null;
  playerName: string | null;
  hasGameItems: boolean;
  items: { name: string; quantity: number; unitPricePaise: number }[];
  payment: { checkoutUrl: string | null; upiIntent: string | null; qrUrl: string | null; expiresAt: string | null } | null;
  testMode: boolean;
}

export function derivePhase(o: Pick<OrderRow, "paymentStatus" | "fulfillmentStatus" | "sessionExpiresAt">, now = new Date()): Phase {
  if (o.paymentStatus === "session_failed") return "failed";
  if (o.paymentStatus === "pending_payment") {
    return o.sessionExpiresAt && now > o.sessionExpiresAt ? "expired" : "awaiting_payment";
  }
  if (o.fulfillmentStatus === "fulfilled" || o.fulfillmentStatus === "not_required") return "success";
  if (o.fulfillmentStatus === "delivery_failed") return "delivery_issue";
  return "delivering";
}

export function toView(order: OrderRow, items: { productName: string; quantity: number; unitPricePaise: number; serverId: string | null }[]): OrderView {
  const phase = derivePhase(order);
  const pending = order.paymentStatus === "pending_payment";
  return {
    ref: order.publicRef,
    phase,
    paymentStatus: order.paymentStatus,
    fulfillmentStatus: order.fulfillmentStatus,
    totalPaise: order.totalPaise,
    payablePaise: order.payablePaise,
    playerName: order.playerName,
    hasGameItems: items.some((i) => i.serverId),
    items: items.map((i) => ({ name: i.productName, quantity: i.quantity, unitPricePaise: i.unitPricePaise })),
    payment: pending
      ? {
          checkoutUrl: order.checkoutUrl,
          upiIntent: order.upiIntent,
          qrUrl: order.qrUrl,
          expiresAt: order.sessionExpiresAt?.toISOString() ?? null,
        }
      : null,
    testMode: order.providerOrderId?.startsWith("mock_") ?? false,
  };
}

const VERIFY_MIN_INTERVAL_MS = 5_000;
const VERIFY_MAX_AGE_MS = 6 * 60 * 60_000;

/** Server-to-server verification fallback for missed webhooks. Throttled per order. */
async function maybeVerifyPending(order: OrderRow): Promise<OrderRow> {
  if (order.paymentStatus !== "pending_payment" || !order.providerOrderId) return order;
  if (order.providerOrderId.startsWith("mock_")) return order;
  if (Date.now() - order.createdAt.getTime() > VERIFY_MAX_AGE_MS) return order;
  const cfg = getGatewayConfig();
  if (cfg.mode !== "live") return order;

  // Claim the verification slot atomically so concurrent polls don't hammer the provider.
  const claimed = await db
    .update(orders)
    .set({ lastVerifiedAt: new Date() })
    .where(
      and(
        eq(orders.id, order.id),
        sql`(${orders.lastVerifiedAt} is null or ${orders.lastVerifiedAt} < now() - interval '5 seconds')`,
      ),
    )
    .returning({ id: orders.id });
  if (claimed.length === 0) return order;

  try {
    const v = await verifyOrder(cfg, order.providerOrderId);
    if (v.state === "paid") {
      await applyVerifiedPayment({
        providerOrderId: order.providerOrderId,
        amountPaise: v.amountPaise,
        eventId: v.utr ?? `order:${order.providerOrderId}`,
      });
      const [fresh] = await db.select().from(orders).where(eq(orders.id, order.id)).limit(1);
      if (fresh?.paymentStatus === "paid") {
        const { kickDeliveryWorker } = await import("./delivery");
        kickDeliveryWorker();
      }
      return fresh ?? order;
    }
  } catch (err) {
    console.error("[orders] verify failed:", err instanceof Error ? err.message : "unknown");
  }
  return order;
}

export async function getOrderViewByToken(token: string): Promise<OrderView | null> {
  const [found] = await db.select().from(orders).where(eq(orders.tokenHash, hashToken(token))).limit(1);
  if (!found) return null;
  const order = await maybeVerifyPending(found);
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, order.id));
  return toView(order, items);
}
