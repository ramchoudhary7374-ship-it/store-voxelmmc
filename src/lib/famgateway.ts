/**
 * Typed server-side adapter for FamGateway (UPI).
 * Documented contract (https://famgateway.in/docs.txt):
 *  - POST {base}/api/create-order  (header X-Api-Key) → { status:"success", data:{ order_id, amount, payable_amount, qr_url, checkout_url, upi_intent, expires_at_ist } }
 *  - GET  {base}/api/verify-order.php?order_id=…  (header X-Api-Key) → { status: success|pending|expired, amount, utr, … }
 *  - Webhook: POST with X-FamGateway-Signature = hex HMAC-SHA256(raw body, API key) and X-FamGateway-Event: payment.success
 * Secrets never leave the server.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { decimalToPaise, paiseToDecimalString } from "./money";

export type GatewayConfig =
  | { mode: "live"; apiKey: string; baseUrl: string; webhookSecret: string }
  | { mode: "mock" }
  | { mode: "unconfigured"; reason: string };

export function getGatewayConfig(env: NodeJS.ProcessEnv = process.env): GatewayConfig {
  if (env.PAYMENTS_MOCK === "true") {
    if (env.NODE_ENV === "production") {
      return { mode: "unconfigured", reason: "PAYMENTS_MOCK is not permitted in production" };
    }
    return { mode: "mock" };
  }
  const apiKey = env.FAMGATEWAY_API_KEY?.trim();
  if (!apiKey) return { mode: "unconfigured", reason: "FAMGATEWAY_API_KEY is not set" };
  const baseUrl = (env.FAMGATEWAY_BASE_URL?.trim() || "https://famgateway.in").replace(/\/+$/, "");
  try {
    const u = new URL(baseUrl);
    if (u.protocol !== "https:" && env.NODE_ENV === "production") {
      return { mode: "unconfigured", reason: "FAMGATEWAY_BASE_URL must be https" };
    }
  } catch {
    return { mode: "unconfigured", reason: "FAMGATEWAY_BASE_URL is invalid" };
  }
  // Per the provider docs, the merchant API key is the HMAC secret. An explicit override is honoured if set.
  const webhookSecret = env.FAMGATEWAY_WEBHOOK_SECRET?.trim() || apiKey;
  return { mode: "live", apiKey, baseUrl, webhookSecret };
}

export interface PaymentSession {
  providerOrderId: string;
  payablePaise: number;
  checkoutUrl: string | null;
  upiIntent: string | null;
  qrUrl: string | null;
  expiresAt: Date;
}

const createOrderResponse = z.object({
  status: z.literal("success"),
  data: z.object({
    order_id: z.string().min(3).max(64),
    amount: z.union([z.string(), z.number()]),
    payable_amount: z.union([z.string(), z.number()]),
    qr_url: z.string().optional(),
    checkout_url: z.string().optional(),
    upi_intent: z.string().optional(),
    expires_at_ist: z.string().optional(),
  }),
});

/** Provider URLs must be https on the provider's own host; UPI intents must be upi://pay. */
function safeProviderUrl(raw: string | undefined, baseUrl: string): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    const base = new URL(baseUrl);
    if (u.protocol !== base.protocol || u.host !== base.host) return null;
    return u.toString();
  } catch {
    return null;
  }
}

function safeUpiIntent(raw: string | undefined): string | null {
  return raw && /^upi:\/\/pay\?[^\s]+$/.test(raw) ? raw : null;
}

/** "02-09-2026 14:30:00" (IST, dd-mm-yyyy) → Date. */
export function parseIstTimestamp(s: string | undefined): Date | null {
  const m = s ? /^(\d{2})-(\d{2})-(\d{4}) (\d{2}):(\d{2}):(\d{2})$/.exec(s) : null;
  if (!m) return null;
  const [, dd, mm, yyyy, hh, mi, ss] = m.map(Number) as unknown as number[];
  const utc = Date.UTC(yyyy, mm - 1, dd, hh, mi, ss) - (5 * 60 + 30) * 60_000;
  return Number.isNaN(utc) ? null : new Date(utc);
}

export class GatewayError extends Error {}

async function fetchJson(url: string, init: RequestInit, timeoutMs = 15_000): Promise<{ status: number; body: unknown }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal, cache: "no-store" });
    const body: unknown = await res.json().catch(() => null);
    return { status: res.status, body };
  } catch {
    throw new GatewayError("Payment gateway unreachable");
  } finally {
    clearTimeout(timer);
  }
}

export async function createPaymentSession(
  cfg: Extract<GatewayConfig, { mode: "live" }>,
  args: { publicRef: string; totalPaise: number; siteUrl: string },
): Promise<PaymentSession> {
  const payload: Record<string, unknown> = {
    amount: paiseToDecimalString(args.totalPaise),
    customer_name: args.publicRef,
    redirect_url: `${args.siteUrl}/?payment=returned`,
  };
  if (args.siteUrl.startsWith("https://")) payload.webhook_url = `${args.siteUrl}/api/webhooks/famgateway`;

  const { status, body } = await fetchJson(`${cfg.baseUrl}/api/create-order`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", "X-Api-Key": cfg.apiKey },
    body: JSON.stringify(payload),
  });
  const parsed = createOrderResponse.safeParse(body);
  if (status < 200 || status >= 300 || !parsed.success) {
    console.error("[famgateway] create-order failed, http status", status);
    throw new GatewayError("Payment gateway rejected the request");
  }
  const d = parsed.data.data;
  const payable = decimalToPaise(d.payable_amount);
  const base = decimalToPaise(d.amount);
  // Provider may add at most a few paise to disambiguate concurrent orders; anything else is refused.
  if (payable === null || base !== args.totalPaise || payable < args.totalPaise || payable - args.totalPaise > 5) {
    console.error("[famgateway] create-order amount mismatch");
    throw new GatewayError("Payment gateway returned an unexpected amount");
  }
  const session: PaymentSession = {
    providerOrderId: d.order_id,
    payablePaise: payable,
    checkoutUrl: safeProviderUrl(d.checkout_url, cfg.baseUrl),
    upiIntent: safeUpiIntent(d.upi_intent),
    qrUrl: safeProviderUrl(d.qr_url, cfg.baseUrl),
    expiresAt: parseIstTimestamp(d.expires_at_ist) ?? new Date(Date.now() + 5 * 60_000),
  };
  if (!session.checkoutUrl && !session.upiIntent && !session.qrUrl) {
    throw new GatewayError("Payment gateway returned no payment instructions");
  }
  return session;
}

const verifyResponse = z.object({
  status: z.string(),
  order_id: z.string().optional(),
  amount: z.union([z.string(), z.number()]).optional(),
  utr: z.string().nullish(),
});

export interface VerifiedStatus {
  state: "paid" | "pending" | "expired" | "unknown";
  amountPaise: number | null;
  utr: string | null;
}

/** Authoritative server-to-server check (API-key authenticated). */
export async function verifyOrder(
  cfg: Extract<GatewayConfig, { mode: "live" }>,
  providerOrderId: string,
): Promise<VerifiedStatus> {
  const { status, body } = await fetchJson(
    `${cfg.baseUrl}/api/verify-order.php?order_id=${encodeURIComponent(providerOrderId)}`,
    { method: "GET", headers: { Accept: "application/json", "X-Api-Key": cfg.apiKey } },
    10_000,
  );
  const parsed = verifyResponse.safeParse(body);
  if (!parsed.success) return { state: "unknown", amountPaise: null, utr: null };
  const s = parsed.data.status.toLowerCase();
  if (s === "success" && status >= 200 && status < 300 && parsed.data.order_id === providerOrderId) {
    return { state: "paid", amountPaise: decimalToPaise(parsed.data.amount), utr: parsed.data.utr ?? null };
  }
  if (s === "pending") return { state: "pending", amountPaise: null, utr: null };
  if (s === "expired") return { state: "expired", amountPaise: null, utr: null };
  return { state: "unknown", amountPaise: null, utr: null };
}

/** Constant-time HMAC-SHA256 hex verification over the exact raw request body. */
export function verifyWebhookSignature(rawBody: string, signature: string | null, secret: string): boolean {
  if (!signature) return false;
  const expected = createHmac("sha256", secret).update(rawBody, "utf8").digest();
  const given = /^[0-9a-fA-F]{64}$/.test(signature.trim()) ? Buffer.from(signature.trim(), "hex") : null;
  if (!given || given.length !== expected.length) return false;
  return timingSafeEqual(given, expected);
}

export function signWebhookBody(rawBody: string, secret: string): string {
  return createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
}

export const webhookPayloadSchema = z.object({
  event: z.string().optional(),
  status: z.string(),
  order_id: z.string().min(3).max(64),
  transaction_id: z.string().max(128).optional(),
  amount: z.union([z.string(), z.number()]),
  utr: z.string().max(64).nullish(),
});
export type WebhookPayload = z.infer<typeof webhookPayloadSchema>;
