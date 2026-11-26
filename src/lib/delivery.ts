import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { ensureDbReady } from "@/db/bootstrap";
import { deliveryJobs, orders } from "@/db/schema";
import type { ServerId } from "./catalog-types";
import { defaultConnector, RconConnectError, RconSendError, type RconConnector } from "./rcon";

export const MAX_CONNECT_ATTEMPTS = 5;
const STUCK_AFTER_SECONDS = 120;

export interface DeliveryJobData {
  id: string;
  orderId: string;
  serverId: ServerId;
  command: string;
  broadcast: string;
  attempts: number;
}

export type DeliveryOutcome =
  | { kind: "delivered"; broadcast: "sent" | "failed" }
  | { kind: "retry"; error: string }
  | { kind: "ambiguous"; error: string }
  | { kind: "failed"; error: string };

/** Responses that mean the server refused / did not understand the command (nothing was granted). */
const REJECTED_RE = /unknown or incomplete command|unknown command|no player was found|usage:|^error/i;

/**
 * Pure delivery attempt: classifies the result without touching the database.
 *  - connect failure  → retry (nothing was sent)
 *  - send failure     → ambiguous (may have run; NEVER auto-retried to avoid duplicate grants)
 *  - explicit refusal → failed (needs operator attention)
 *  - success          → delivered, then the exact broadcast is sent (best effort, never retried)
 */
export async function attemptDelivery(job: DeliveryJobData, connector: RconConnector = defaultConnector): Promise<DeliveryOutcome> {
  let session;
  try {
    session = await connector(job.serverId);
  } catch (err) {
    const msg = err instanceof RconConnectError ? err.message : "Unexpected RCON connection error";
    return job.attempts >= MAX_CONNECT_ATTEMPTS ? { kind: "failed", error: msg } : { kind: "retry", error: msg };
  }
  try {
    let response: string;
    try {
      response = await session.send(job.command);
    } catch (err) {
      const msg = err instanceof RconSendError ? err.message : "RCON send failed";
      return { kind: "ambiguous", error: `${msg}; outcome unknown, manual review required` };
    }
    if (REJECTED_RE.test(response.trim())) {
      return { kind: "failed", error: `Server rejected command: ${response.trim().slice(0, 120)}` };
    }
    let broadcast: "sent" | "failed" = "sent";
    try {
      await session.send(job.broadcast);
    } catch {
      broadcast = "failed";
    }
    return { kind: "delivered", broadcast };
  } finally {
    await session.close().catch(() => undefined);
  }
}

function backoffSeconds(attempts: number): number {
  return Math.min(30 * 2 ** (attempts - 1), 900);
}

export async function refreshOrderFulfillment(orderId: string): Promise<void> {
  const rows = await db
    .select({ status: deliveryJobs.status, n: sql<number>`count(*)::int` })
    .from(deliveryJobs)
    .where(eq(deliveryJobs.orderId, orderId))
    .groupBy(deliveryJobs.status);
  const c = Object.fromEntries(rows.map((r) => [r.status, r.n])) as Record<string, number>;
  const total = rows.reduce((s, r) => s + r.n, 0);
  if (total === 0) return;
  let next: string;
  if ((c.delivered ?? 0) === total) next = "fulfilled";
  else if ((c.needs_review ?? 0) + (c.failed ?? 0) > 0) next = "delivery_failed";
  else if ((c.sending ?? 0) > 0) next = "fulfilling";
  else next = "queued";
  await db.update(orders).set({ fulfillmentStatus: next }).where(sql`${orders.id} = ${orderId} and ${orders.paymentStatus} = 'paid'`);
}

/** A job stuck in `sending` means the worker died mid-command: outcome unknown → manual review. */
async function recoverStuckJobs(): Promise<void> {
  const res = await db.execute(sql`
    update delivery_jobs
       set status = 'needs_review', last_error = 'Worker stopped mid-delivery; outcome unknown, manual review required', updated_at = now()
     where status = 'sending' and locked_at < now() - make_interval(secs => ${STUCK_AFTER_SECONDS})
     returning order_id`);
  const ids = new Set((res.rows as { order_id: string }[]).map((r) => r.order_id));
  for (const id of ids) await refreshOrderFulfillment(id);
}

/** Claims one job with SKIP LOCKED. Only jobs whose order is verified-paid can ever be claimed. */
async function claimJob(orderId?: string): Promise<DeliveryJobData | null> {
  const res = await db.execute(sql`
    update delivery_jobs
       set status = 'sending', attempts = attempts + 1, locked_at = now(), updated_at = now()
     where id = (
       select j.id from delivery_jobs j
        where j.status = 'queued' and j.next_attempt_at <= now()
          and exists (select 1 from orders o where o.id = j.order_id and o.payment_status = 'paid')
          ${orderId ? sql`and j.order_id = ${orderId}` : sql``}
        order by j.created_at
        for update skip locked
        limit 1)
    returning id, order_id, server_id, command, broadcast, attempts`);
  const r = res.rows[0] as
    | { id: string; order_id: string; server_id: ServerId; command: string; broadcast: string; attempts: number }
    | undefined;
  return r ? { id: r.id, orderId: r.order_id, serverId: r.server_id, command: r.command, broadcast: r.broadcast, attempts: r.attempts } : null;
}

async function applyOutcome(job: DeliveryJobData, outcome: DeliveryOutcome): Promise<void> {
  const base = { lockedAt: null, updatedAt: new Date() };
  switch (outcome.kind) {
    case "delivered":
      await db.update(deliveryJobs).set({ ...base, status: "delivered", completedAt: new Date(), lastError: null, broadcastStatus: outcome.broadcast }).where(eq(deliveryJobs.id, job.id));
      break;
    case "retry":
      await db.update(deliveryJobs).set({ ...base, status: "queued", lastError: outcome.error, nextAttemptAt: new Date(Date.now() + backoffSeconds(job.attempts) * 1000) }).where(eq(deliveryJobs.id, job.id));
      break;
    case "ambiguous":
      await db.update(deliveryJobs).set({ ...base, status: "needs_review", lastError: outcome.error }).where(eq(deliveryJobs.id, job.id));
      break;
    case "failed":
      await db.update(deliveryJobs).set({ ...base, status: "failed", lastError: outcome.error }).where(eq(deliveryJobs.id, job.id));
      break;
  }
  if (outcome.kind !== "delivered") console.error(`[delivery] job ${job.id} → ${outcome.kind}: ${outcome.error}`);
  await refreshOrderFulfillment(job.orderId);
}

let running = false;

export async function processDeliveryQueue(opts: { connector?: RconConnector; maxJobs?: number; orderId?: string } = {}): Promise<{ processed: number }> {
  if (running && !opts.orderId) return { processed: 0 };
  const owner = !opts.orderId;
  if (owner) running = true;
  let processed = 0;
  try {
    await recoverStuckJobs();
    const max = opts.maxJobs ?? 25;
    while (processed < max) {
      const job = await claimJob(opts.orderId);
      if (!job) break;
      await refreshOrderFulfillment(job.orderId);
      const outcome = await attemptDelivery(job, opts.connector ?? defaultConnector);
      await applyOutcome(job, outcome);
      processed++;
    }
  } finally {
    if (owner) running = false;
  }
  return { processed };
}

export function kickDeliveryWorker(): void {
  setTimeout(() => {
    processDeliveryQueue().catch((e) => console.error("[delivery] worker error:", e instanceof Error ? e.message : "unknown"));
  }, 0);
}

const g = globalThis as typeof globalThis & { __voxelWorker?: ReturnType<typeof setInterval> };

export function startDeliveryWorker(): void {
  if (g.__voxelWorker) return;
  g.__voxelWorker = setInterval(async () => {
    if (!(await ensureDbReady())) return;
    processDeliveryQueue().catch((e) => console.error("[delivery] worker error:", e instanceof Error ? e.message : "unknown"));
  }, 15_000);
  g.__voxelWorker.unref?.();
}
