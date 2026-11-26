import type { Pool } from "pg";

/**
 * Idempotent, non-destructive bootstrap. Mirrors src/db/schema.ts (same names)
 * so that a later `drizzle-kit push` sees no differences.
 * Only CREATE ... IF NOT EXISTS statements are used – nothing is ever dropped or altered.
 */
export const BOOTSTRAP_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS "orders" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "public_ref" text NOT NULL,
    "token_hash" text NOT NULL,
    "request_hash" text NOT NULL,
    "currency" text DEFAULT 'INR' NOT NULL,
    "total_paise" integer NOT NULL,
    "payment_status" text DEFAULT 'pending_payment' NOT NULL,
    "fulfillment_status" text DEFAULT 'not_started' NOT NULL,
    "player_name" text,
    "edition" text,
    "supporter_note" text,
    "public_display_consent" boolean DEFAULT false NOT NULL,
    "provider" text DEFAULT 'famgateway' NOT NULL,
    "provider_order_id" text,
    "payable_paise" integer,
    "checkout_url" text,
    "upi_intent" text,
    "qr_url" text,
    "session_expires_at" timestamp with time zone,
    "snapshot" jsonb NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "paid_at" timestamp with time zone,
    "last_verified_at" timestamp with time zone
  )`,
  `CREATE TABLE IF NOT EXISTS "order_items" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "order_id" uuid NOT NULL,
    "product_id" text NOT NULL,
    "variant_id" text,
    "product_name" text NOT NULL,
    "server_id" text,
    "unit_price_paise" integer NOT NULL,
    "quantity" integer DEFAULT 1 NOT NULL,
    "snapshot" jsonb NOT NULL,
    CONSTRAINT "order_items_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action
  )`,
  `CREATE TABLE IF NOT EXISTS "payment_events" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "provider" text NOT NULL,
    "event_id" text NOT NULL,
    "order_id" uuid,
    "provider_order_id" text,
    "amount_paise" integer,
    "outcome" text NOT NULL,
    "received_at" timestamp with time zone DEFAULT now() NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS "delivery_jobs" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "order_id" uuid NOT NULL,
    "order_item_id" uuid NOT NULL,
    "unit_index" integer NOT NULL,
    "server_id" text NOT NULL,
    "command" text NOT NULL,
    "broadcast" text NOT NULL,
    "status" text DEFAULT 'queued' NOT NULL,
    "attempts" integer DEFAULT 0 NOT NULL,
    "last_error" text,
    "broadcast_status" text DEFAULT 'pending' NOT NULL,
    "locked_at" timestamp with time zone,
    "next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
    "completed_at" timestamp with time zone,
    CONSTRAINT "delivery_jobs_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action,
    CONSTRAINT "delivery_jobs_order_item_id_order_items_id_fk" FOREIGN KEY ("order_item_id") REFERENCES "public"."order_items"("id") ON DELETE cascade ON UPDATE no action
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "delivery_jobs_item_unit_uq" ON "delivery_jobs" USING btree ("order_item_id","unit_index")`,
  `CREATE INDEX IF NOT EXISTS "delivery_jobs_claim_idx" ON "delivery_jobs" USING btree ("status","next_attempt_at")`,
  `CREATE INDEX IF NOT EXISTS "delivery_jobs_order_idx" ON "delivery_jobs" USING btree ("order_id")`,
  `CREATE INDEX IF NOT EXISTS "order_items_order_idx" ON "order_items" USING btree ("order_id")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "orders_token_hash_uq" ON "orders" USING btree ("token_hash")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "orders_public_ref_uq" ON "orders" USING btree ("public_ref")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "orders_provider_order_uq" ON "orders" USING btree ("provider_order_id")`,
  `CREATE INDEX IF NOT EXISTS "orders_paid_at_idx" ON "orders" USING btree ("payment_status","paid_at")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "payment_events_provider_event_uq" ON "payment_events" USING btree ("provider","event_id")`,
];

export const REQUIRED_TABLES = ["orders", "order_items", "payment_events", "delivery_jobs"] as const;

/** Arbitrary constant used as the Postgres advisory lock key for bootstrap. */
const BOOTSTRAP_LOCK_KEY = 7_420_190_001;

export async function verifyTables(pool: Pool): Promise<boolean> {
  const res = await pool.query<{ table_name: string }>(
    `select table_name from information_schema.tables where table_schema = 'public' and table_name = any($1)`,
    [REQUIRED_TABLES as unknown as string[]],
  );
  return REQUIRED_TABLES.every((t) => res.rows.some((r) => r.table_name === t));
}

export async function runBootstrap(pool: Pool, opts: { applyDdl: boolean }): Promise<void> {
  const client = await pool.connect();
  try {
    // Serialises concurrent startups (multiple instances / dev reloads).
    await client.query("select pg_advisory_lock($1)", [BOOTSTRAP_LOCK_KEY]);
    try {
      if (opts.applyDdl && !(await verifyTables(pool))) {
        await client.query("begin");
        try {
          for (const stmt of BOOTSTRAP_STATEMENTS) await client.query(stmt);
          await client.query("commit");
        } catch (err) {
          await client.query("rollback");
          throw err;
        }
      } else if (opts.applyDdl) {
        // Tables exist: still ensure indexes (all IF NOT EXISTS, cheap, never destructive).
        for (const stmt of BOOTSTRAP_STATEMENTS.filter((s) => s.includes("INDEX"))) {
          await client.query(stmt);
        }
      }
      if (!(await verifyTables(pool))) {
        throw new Error("Required database tables are missing after bootstrap");
      }
    } finally {
      await client.query("select pg_advisory_unlock($1)", [BOOTSTRAP_LOCK_KEY]);
    }
  } finally {
    client.release();
  }
}

type ReadyState = { ready: boolean; checkedAt: number; inflight: Promise<boolean> | null };
const g = globalThis as typeof globalThis & { __voxelDbReady?: ReadyState };

/**
 * Cached readiness gate. DDL runs at most once per process (and is guarded by an
 * advisory lock across processes) – never per request. A failed attempt is retried
 * after a short cool-down so the service self-heals when Postgres comes back.
 */
export async function ensureDbReady(): Promise<boolean> {
  const state = (g.__voxelDbReady ??= { ready: false, checkedAt: 0, inflight: null });
  if (state.ready) return true;
  if (state.inflight) return state.inflight;
  if (Date.now() - state.checkedAt < 5_000) return false;

  state.inflight = (async () => {
    try {
      const { pool } = await import("./index");
      await runBootstrap(pool, { applyDdl: process.env.AUTO_DB_PUSH !== "false" });
      state.ready = true;
      return true;
    } catch (err) {
      console.error("[db] bootstrap failed:", err instanceof Error ? err.message : "unknown error");
      return false;
    } finally {
      state.checkedAt = Date.now();
      state.inflight = null;
    }
  })();
  return state.inflight;
}
