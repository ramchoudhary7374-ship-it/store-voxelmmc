import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * Payment state, fulfillment state and public-display state are intentionally
 * separate columns.
 *
 * payment_status:     pending_payment | session_failed | paid | refunded
 * fulfillment_status: not_started | queued | fulfilling | fulfilled | delivery_failed | not_required
 */
export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    publicRef: text("public_ref").notNull(),
    /** sha256 of the unguessable client-generated order token. Doubles as the idempotency key. */
    tokenHash: text("token_hash").notNull(),
    requestHash: text("request_hash").notNull(),
    currency: text("currency").notNull().default("INR"),
    totalPaise: integer("total_paise").notNull(),
    paymentStatus: text("payment_status").notNull().default("pending_payment"),
    fulfillmentStatus: text("fulfillment_status").notNull().default("not_started"),
    playerName: text("player_name"),
    edition: text("edition"),
    supporterNote: text("supporter_note"),
    publicDisplayConsent: boolean("public_display_consent").notNull().default(false),
    provider: text("provider").notNull().default("famgateway"),
    providerOrderId: text("provider_order_id"),
    payablePaise: integer("payable_paise"),
    checkoutUrl: text("checkout_url"),
    upiIntent: text("upi_intent"),
    qrUrl: text("qr_url"),
    sessionExpiresAt: timestamp("session_expires_at", { withTimezone: true }),
    snapshot: jsonb("snapshot").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("orders_token_hash_uq").on(t.tokenHash),
    uniqueIndex("orders_public_ref_uq").on(t.publicRef),
    uniqueIndex("orders_provider_order_uq").on(t.providerOrderId),
    index("orders_paid_at_idx").on(t.paymentStatus, t.paidAt),
  ],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    productId: text("product_id").notNull(),
    variantId: text("variant_id"),
    productName: text("product_name").notNull(),
    serverId: text("server_id"),
    unitPricePaise: integer("unit_price_paise").notNull(),
    quantity: integer("quantity").notNull().default(1),
    snapshot: jsonb("snapshot").notNull(),
  },
  (t) => [index("order_items_order_idx").on(t.orderId)],
);

export const paymentEvents = pgTable(
  "payment_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    provider: text("provider").notNull(),
    eventId: text("event_id").notNull(),
    orderId: uuid("order_id"),
    providerOrderId: text("provider_order_id"),
    amountPaise: integer("amount_paise"),
    /** applied | duplicate | amount_mismatch | unmatched | ignored */
    outcome: text("outcome").notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("payment_events_provider_event_uq").on(t.provider, t.eventId)],
);

/**
 * Delivery outbox. status: queued | sending | delivered | needs_review | failed
 * `needs_review` = RCON outcome is ambiguous; never retried automatically.
 */
export const deliveryJobs = pgTable(
  "delivery_jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    orderItemId: uuid("order_item_id")
      .notNull()
      .references(() => orderItems.id, { onDelete: "cascade" }),
    unitIndex: integer("unit_index").notNull(),
    serverId: text("server_id").notNull(),
    command: text("command").notNull(),
    broadcast: text("broadcast").notNull(),
    status: text("status").notNull().default("queued"),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    broadcastStatus: text("broadcast_status").notNull().default("pending"),
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("delivery_jobs_item_unit_uq").on(t.orderItemId, t.unitIndex),
    index("delivery_jobs_claim_idx").on(t.status, t.nextAttemptAt),
    index("delivery_jobs_order_idx").on(t.orderId),
  ],
);
