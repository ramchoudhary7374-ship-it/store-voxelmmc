import { ensureDbReady } from "@/db/bootstrap";
import { getGatewayConfig } from "@/lib/famgateway";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Readiness: database reachable and required tables verified. Never reveals configuration details. */
export async function GET() {
  const ready = await ensureDbReady();
  const checkout = ready && getGatewayConfig().mode !== "unconfigured";
  return Response.json(
    { ok: ready, database: ready ? "ready" : "unavailable", checkout },
    { status: ready ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
