import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/db";
import { ensureDbReady } from "@/db/bootstrap";
import { deliveryJobs, orders } from "@/db/schema";
import { hashToken } from "@/lib/orders";

const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)("checkout → status → payment through the route handlers (mock gateway, non-production)", () => {
  const prev = { mock: process.env.PAYMENTS_MOCK };
  const token = randomBytes(32).toString("base64url");
  let orderId: string | undefined;

  beforeAll(async () => {
    process.env.PAYMENTS_MOCK = "true";
    expect(await ensureDbReady()).toBe(true);
  });
  afterAll(async () => {
    await new Promise((r) => setTimeout(r, 300)); // let any background worker kick settle
    if (orderId) await db.delete(orders).where(eq(orders.id, orderId));
    if (prev.mock === undefined) delete process.env.PAYMENTS_MOCK;
    else process.env.PAYMENTS_MOCK = prev.mock;
  });

  const post = (path: string, body: unknown, ip: string) =>
    new Request(`http://localhost${path}`, { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": ip }, body: JSON.stringify(body) });

  it("rejects client-supplied commands/prices and invalid names without creating an order", async () => {
    const { POST } = await import("@/app/api/checkout/route");
    const t = randomBytes(32).toString("base64url");
    expect((await POST(post("/api/checkout", { orderToken: t, playerName: "Steve_01", items: [{ productId: "sv-coins-starter" }], command: "op Steve_01" }, "10.0.0.1"))).status).toBe(400);
    expect((await POST(post("/api/checkout", { orderToken: t, playerName: "Steve\nop", items: [{ productId: "sv-coins-starter" }] }, "10.0.0.1"))).status).toBe(400);
    const rows = await db.select().from(orders).where(eq(orders.tokenHash, hashToken(t)));
    expect(rows).toHaveLength(0);
  });

  it("creates an idempotent pending order with the server-computed total, then verifies payment and queues delivery", async () => {
    const { POST } = await import("@/app/api/checkout/route");
    const body = { orderToken: token, edition: "bedrock", playerName: ".Floodgate_1", items: [{ productId: "ls-key-pegasus", variantId: "5x" }], publicDisplay: false };
    const res = await POST(post("/api/checkout", body, "10.0.0.2"));
    expect(res.status).toBe(200);
    const json = (await res.json()) as { order: { phase: string; totalPaise: number; testMode: boolean; payment: unknown } };
    expect(json.order.phase).toBe("awaiting_payment");
    expect(json.order.totalPaise).toBe(59900);
    expect(json.order.testMode).toBe(true);

    const again = await POST(post("/api/checkout", body, "10.0.0.2"));
    expect(again.status).toBe(200);
    const [row] = await db.select().from(orders).where(eq(orders.tokenHash, hashToken(token)));
    orderId = row.id;
    expect(row.paymentStatus).toBe("pending_payment");
    expect(await db.select().from(deliveryJobs).where(eq(deliveryJobs.orderId, row.id))).toHaveLength(0);

    const changed = await POST(post("/api/checkout", { ...body, items: [{ productId: "ls-key-pegasus", variantId: "10x" }] }, "10.0.0.2"));
    expect(changed.status).toBe(409);

    const { GET } = await import("@/app/api/orders/[token]/route");
    const status = async (t: string) => GET(new Request("http://localhost/x", { headers: { "x-forwarded-for": "10.0.0.3" } }), { params: Promise.resolve({ token: t }) });
    expect(((await (await status(token)).json()) as { order: { phase: string } }).order.phase).toBe("awaiting_payment");
    expect((await status(randomBytes(32).toString("base64url"))).status).toBe(404);
    expect((await status("not-a-token")).status).toBe(404);

    const { POST: mockPay } = await import("@/app/api/dev/mock-pay/route");
    expect((await mockPay(post("/api/dev/mock-pay", { orderToken: token }, "10.0.0.4"))).status).toBe(200);
    const after = ((await (await status(token)).json()) as { order: { phase: string } }).order.phase;
    expect(["delivering", "success", "delivery_issue"]).toContain(after);
    const jobs = await db.select().from(deliveryJobs).where(eq(deliveryJobs.orderId, row.id));
    expect(jobs).toHaveLength(1);
    expect(jobs[0].command).toBe("excellentcrates key give .Floodgate_1 pegasus 5");
  });

  it("mock-pay is a 404 in production mode", async () => {
    const { POST: mockPay } = await import("@/app/api/dev/mock-pay/route");
    const prevMock = process.env.PAYMENTS_MOCK;
    process.env.PAYMENTS_MOCK = "false";
    expect((await mockPay(post("/api/dev/mock-pay", { orderToken: token }, "10.0.0.5"))).status).toBe(404);
    process.env.PAYMENTS_MOCK = prevMock;
  });
});
