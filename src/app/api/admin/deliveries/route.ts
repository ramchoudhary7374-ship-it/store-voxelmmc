import { createHash, timingSafeEqual } from "node:crypto";
import { desc, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { ensureDbReady } from "@/db/bootstrap";
import { deliveryJobs } from "@/db/schema";
import { refreshOrderFulfillment, kickDeliveryWorker } from "@/lib/delivery";
import { jsonError, limited } from "@/lib/security";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Operator-only. Disabled (404) unless ADMIN_API_TOKEN is set. Send `Authorization: Bearer <token>`. */
function authorised(req: Request): boolean | null {
  const token = process.env.ADMIN_API_TOKEN;
  if (!token) return null;
  const given = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(token).digest();
  return timingSafeEqual(a, b);
}

export async function GET(req: Request) {
  const rl = await limited(req, "admin", 30, 60);
  if (rl) return rl;
  const auth = authorised(req);
  if (auth === null) return jsonError(404, "Not found.");
  if (!auth) return jsonError(401, "Unauthorized.");
  if (!(await ensureDbReady())) return jsonError(503, "Database unavailable.");

  const counts = await db
    .select({ status: deliveryJobs.status, n: sql<number>`count(*)::int` })
    .from(deliveryJobs)
    .groupBy(deliveryJobs.status);
  const attention = await db
    .select({
      id: deliveryJobs.id,
      orderId: deliveryJobs.orderId,
      serverId: deliveryJobs.serverId,
      status: deliveryJobs.status,
      attempts: deliveryJobs.attempts,
      lastError: deliveryJobs.lastError,
      updatedAt: deliveryJobs.updatedAt,
    })
    .from(deliveryJobs)
    .where(inArray(deliveryJobs.status, ["needs_review", "failed", "queued", "sending"]))
    .orderBy(desc(deliveryJobs.updatedAt))
    .limit(100);
  return Response.json({ ok: true, counts, attention });
}

const requeueSchema = z.object({ jobId: z.string().uuid() });

/** Explicit operator decision to retry a needs_review/failed job (after confirming in-game it was NOT granted). */
export async function POST(req: Request) {
  const rl = await limited(req, "admin", 30, 60);
  if (rl) return rl;
  const auth = authorised(req);
  if (auth === null) return jsonError(404, "Not found.");
  if (!auth) return jsonError(401, "Unauthorized.");
  if (!(await ensureDbReady())) return jsonError(503, "Database unavailable.");
  const parsed = requeueSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Invalid request.");
  const rows = await db
    .update(deliveryJobs)
    .set({ status: "queued", attempts: 0, nextAttemptAt: new Date(), lastError: null, updatedAt: new Date() })
    .where(sql`${deliveryJobs.id} = ${parsed.data.jobId} and ${deliveryJobs.status} in ('needs_review','failed')`)
    .returning({ orderId: deliveryJobs.orderId });
  if (rows.length === 0) return jsonError(404, "No requeueable job found.");
  await refreshOrderFulfillment(rows[0].orderId);
  kickDeliveryWorker();
  return Response.json({ ok: true });
}
