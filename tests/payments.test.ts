import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/db";
import { ensureDbReady } from "@/db/bootstrap";
import { deliveryJobs, orders, paymentEvents } from "@/db/schema";
import { attemptDelivery, processDeliveryQueue } from "@/lib/delivery";
import { signWebhookBody, verifyWebhookSignature } from "@/lib/famgateway";
import { buildOrder } from "@/lib/order-builder";
import { applyVerifiedPayment, attachSession, createPendingOrder } from "@/lib/orders";
import { RconConnectError, RconSendError, type RconConnector } from "@/lib/rcon";
import { checkoutSchema } from "@/lib/validation";

const SECRET = "test-secret-key";

describe("webhook signature (no database needed)", () => {
  const body = JSON.stringify({ status: "success", order_id: "fg_ABC12345", amount: 49, utr: "1" });
  it("accepts a correct HMAC-SHA256 over the raw body and rejects everything else", () => {
    const sig = signWebhookBody(body, SECRET);
    expect(verifyWebhookSignature(body, sig, SECRET)).toBe(true);
    expect(verifyWebhookSignature(body + " ", sig, SECRET)).toBe(false);
    expect(verifyWebhookSignature(body, sig, "other")).toBe(false);
    expect(verifyWebhookSignature(body, null, SECRET)).toBe(false);
    expect(verifyWebhookSignature(body, "zz", SECRET)).toBe(false);
    expect(verifyWebhookSignature(body, sig.slice(0, 10), SECRET)).toBe(false);
  });

  it("webhook route returns 401 on a bad signature and 503 when unconfigured", async () => {
    const { POST } = await import("@/app/api/webhooks/famgateway/route");
    const prev = { k: process.env.FAMGATEWAY_API_KEY, s: process.env.FAMGATEWAY_WEBHOOK_SECRET };
    process.env.FAMGATEWAY_API_KEY = SECRET;
    delete process.env.FAMGATEWAY_WEBHOOK_SECRET;
    const mk = (sig?: string) =>
      new Request("http://localhost/api/webhooks/famgateway", {
        method: "POST",
        headers: sig ? { "x-famgateway-signature": sig, "x-forwarded-for": "9.9.9.9" } : { "x-forwarded-for": "9.9.9.9" },
        body,
      });
    expect((await POST(mk("0".repeat(64)))).status).toBe(401);
    expect((await POST(mk())).status).toBe(401);
    delete process.env.FAMGATEWAY_API_KEY;
    expect((await POST(mk(signWebhookBody(body, SECRET)))).status).toBe(503);
    if (prev.k) process.env.FAMGATEWAY_API_KEY = prev.k;
    if (prev.s) process.env.FAMGATEWAY_WEBHOOK_SECRET = prev.s;
  });
});

describe("delivery attempt classification (no database needed)", () => {
  const job = { id: "j", orderId: "o", serverId: "lifesteal" as const, command: "lp user A parent add royal", broadcast: "broadcast hi", attempts: 1 };
  it("connect failure is retryable; exhausted attempts fail", async () => {
    const c: RconConnector = async () => {
      throw new RconConnectError("down");
    };
    expect((await attemptDelivery(job, c)).kind).toBe("retry");
    expect((await attemptDelivery({ ...job, attempts: 5 }, c)).kind).toBe("failed");
  });
  it("send failure is ambiguous and the broadcast is not sent", async () => {
    const sent: string[] = [];
    const c: RconConnector = async () => ({
      send: async (cmd) => {
        sent.push(cmd);
        throw new RconSendError("timeout");
      },
      close: async () => undefined,
    });
    expect((await attemptDelivery(job, c)).kind).toBe("ambiguous");
    expect(sent).toEqual([job.command]);
  });
  it("sends the command then the broadcast, and treats a refusal as failed with no broadcast", async () => {
    const sent: string[] = [];
    const ok: RconConnector = async () => ({ send: async (c) => (sent.push(c), ""), close: async () => undefined });
    expect(await attemptDelivery(job, ok)).toEqual({ kind: "delivered", broadcast: "sent" });
    expect(sent).toEqual([job.command, job.broadcast]);
    const sent2: string[] = [];
    const refuse: RconConnector = async () => ({ send: async (c) => (sent2.push(c), "Unknown or incomplete command"), close: async () => undefined });
    expect((await attemptDelivery(job, refuse)).kind).toBe("failed");
    expect(sent2).toEqual([job.command]);
  });
});

const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)("payment → delivery lifecycle (PostgreSQL)", () => {
  const created: string[] = [];
  beforeAll(async () => {
    expect(await ensureDbReady()).toBe(true);
  });
  afterAll(async () => {
    for (const id of created) await db.delete(orders).where(eq(orders.id, id));
    for (const id of created) await db.delete(paymentEvents).where(eq(paymentEvents.orderId, id));
  });

  async function makeOrder(items: { productId: string; variantId?: string }[] = [{ productId: "ls-rank-royal" }]) {
    const input = checkoutSchema.parse({ orderToken: randomBytes(32).toString("base64url"), playerName: "Steve_01", items });
    const built = buildOrder(input);
    const res = await createPendingOrder(input, built);
    if (res.kind === "conflict") throw new Error("conflict");
    created.push(res.order.id);
    const providerOrderId = `fg_T${randomBytes(4).toString("hex")}`;
    await attachSession(res.order.id, { providerOrderId, payablePaise: built.totalPaise, checkoutUrl: null, upiIntent: null, qrUrl: null, expiresAt: new Date(Date.now() + 300_000) });
    return { order: res.order, providerOrderId, total: built.totalPaise, input, built };
  }
  const jobsOf = (orderId: string) => db.select().from(deliveryJobs).where(eq(deliveryJobs.orderId, orderId));
  const recorder = () => {
    const calls: string[] = [];
    const connector: RconConnector = async () => ({ send: async (c) => (calls.push(c), ""), close: async () => undefined });
    return { calls, connector };
  };

  it("creating an order is idempotent for the same token and rejects a changed payload", async () => {
    const a = await makeOrder();
    const again = await createPendingOrder(a.input, a.built);
    expect(again.kind).toBe("existing");
    const changed = checkoutSchema.parse({ ...a.input, items: [{ productId: "ls-rank-faith" }] });
    expect((await createPendingOrder(changed, buildOrder(changed))).kind).toBe("conflict");
  });

  it("no RCON delivery happens before verified payment, even for a forced job row", async () => {
    const o = await makeOrder();
    expect(await jobsOf(o.order.id)).toHaveLength(0);
    await db.insert(deliveryJobs).values({
      orderId: o.order.id,
      orderItemId: await firstItemId(o.order.id),
      unitIndex: 0,
      serverId: "lifesteal",
      command: "lp user Steve_01 parent add royal",
      broadcast: "broadcast x",
    });
    const { calls, connector } = recorder();
    expect((await processDeliveryQueue({ connector, orderId: o.order.id })).processed).toBe(0);
    expect(calls).toHaveLength(0);
  });

  it("amount mismatch does not mark paid or create jobs", async () => {
    const o = await makeOrder();
    expect((await applyVerifiedPayment({ providerOrderId: o.providerOrderId, amountPaise: 100, eventId: `u${o.providerOrderId}` })).result).toBe("amount_mismatch");
    const [row] = await db.select().from(orders).where(eq(orders.id, o.order.id));
    expect(row.paymentStatus).toBe("pending_payment");
    expect(await jobsOf(o.order.id)).toHaveLength(0);
    expect((await applyVerifiedPayment({ providerOrderId: "fg_UNKNOWN0", amountPaise: 100, eventId: "x" })).result).toBe("unmatched");
  });

  it("verified payment queues exactly one job; replays and duplicates are no-ops; delivery runs once", async () => {
    const o = await makeOrder();
    const ev = `utr-${o.providerOrderId}`;
    expect((await applyVerifiedPayment({ providerOrderId: o.providerOrderId, amountPaise: o.total, eventId: ev })).result).toBe("applied");
    expect((await applyVerifiedPayment({ providerOrderId: o.providerOrderId, amountPaise: o.total, eventId: ev })).result).toMatch(/^(duplicate|already_paid)$/);
    expect((await applyVerifiedPayment({ providerOrderId: o.providerOrderId, amountPaise: o.total, eventId: `${ev}-2` })).result).toBe("already_paid");
    expect(await jobsOf(o.order.id)).toHaveLength(1);

    const { calls, connector } = recorder();
    await processDeliveryQueue({ connector, orderId: o.order.id });
    await processDeliveryQueue({ connector, orderId: o.order.id });
    expect(calls).toEqual([
      "lp user Steve_01 parent add royal",
      "broadcast &d&l[VOXELMMC STORE] &eSteve_01 &fjust purchased &dROYAL Rank &fat &estore.voxelmmc.fun&f!",
    ]);
    const [row] = await db.select().from(orders).where(eq(orders.id, o.order.id));
    expect(row.paymentStatus).toBe("paid");
    expect(row.fulfillmentStatus).toBe("fulfilled");
  });

  it("ambiguous RCON failure parks the job for review and is never retried automatically", async () => {
    const o = await makeOrder();
    await applyVerifiedPayment({ providerOrderId: o.providerOrderId, amountPaise: o.total, eventId: `utr-${o.providerOrderId}` });
    const sent: string[] = [];
    const flaky: RconConnector = async () => ({
      send: async (c) => {
        sent.push(c);
        throw new RconSendError("timeout");
      },
      close: async () => undefined,
    });
    await processDeliveryQueue({ connector: flaky, orderId: o.order.id });
    await processDeliveryQueue({ connector: flaky, orderId: o.order.id });
    expect(sent).toHaveLength(1);
    const [job] = await jobsOf(o.order.id);
    expect(job.status).toBe("needs_review");
    const [row] = await db.select().from(orders).where(eq(orders.id, o.order.id));
    expect(row.paymentStatus).toBe("paid");
    expect(row.fulfillmentStatus).toBe("delivery_failed");
  });

  it("connect failures are re-queued with backoff, not lost", async () => {
    const o = await makeOrder();
    await applyVerifiedPayment({ providerOrderId: o.providerOrderId, amountPaise: o.total, eventId: `utr-${o.providerOrderId}` });
    const down: RconConnector = async () => {
      throw new RconConnectError("down");
    };
    await processDeliveryQueue({ connector: down, orderId: o.order.id });
    const [job] = await jobsOf(o.order.id);
    expect(job.status).toBe("queued");
    expect(job.attempts).toBe(1);
    expect(job.nextAttemptAt.getTime()).toBeGreaterThan(Date.now());
  });

  async function firstItemId(orderId: string): Promise<string> {
    const { orderItems } = await import("@/db/schema");
    const [it] = await db.select().from(orderItems).where(eq(orderItems.orderId, orderId));
    return it.id;
  }
});
