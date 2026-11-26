export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;

  const { ensureDbReady } = await import("./db/bootstrap");
  const ready = await ensureDbReady();
  if (!ready) {
    console.error("[startup] database not ready – checkout disabled until bootstrap succeeds");
  }

  // Lightweight in-process delivery worker. Jobs live in Postgres (outbox), so a
  // crash never loses work; ambiguous jobs are never retried automatically.
  const { startDeliveryWorker } = await import("./lib/delivery");
  startDeliveryWorker();
}
