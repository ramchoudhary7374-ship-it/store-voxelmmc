import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

export function clientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  return (xff?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown").slice(0, 64);
}

export function jsonError(status: number, message: string, extra?: Record<string, unknown>): Response {
  return Response.json({ ok: false, error: message, ...extra }, { status, headers: { "Cache-Control": "no-store" } });
}

export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || "https://store.voxelmmc.fun").replace(/\/+$/, "");
}

/** Browsers always send Origin on cross-site POSTs; require it to match this site (or the request host). */
export function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return process.env.NODE_ENV !== "production";
  try {
    const o = new URL(origin);
    const allowed = new Set<string>([new URL(siteUrl()).host]);
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    if (host) allowed.add(host);
    return allowed.has(o.host);
  } catch {
    return false;
  }
}

// ---- rate limiting: Upstash when configured, in-memory sliding window otherwise ----

const memory = new Map<string, number[]>();
const limiters = new Map<string, Ratelimit>();

function upstash(name: string, limit: number, windowSec: number): Ratelimit | null {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  const k = `${name}:${limit}:${windowSec}`;
  let l = limiters.get(k);
  if (!l) {
    l = new Ratelimit({
      redis: new Redis({ url, token }),
      limiter: Ratelimit.slidingWindow(limit, `${windowSec} s`),
      prefix: `voxelmmc:${name}`,
    });
    limiters.set(k, l);
  }
  return l;
}

/** Returns true when the request is allowed. */
export async function allow(name: string, key: string, limit: number, windowSec: number): Promise<boolean> {
  const remote = upstash(name, limit, windowSec);
  if (remote) {
    try {
      return (await remote.limit(key)).success;
    } catch {
      // fall through to the local limiter if Redis is unreachable
    }
  }
  const now = Date.now();
  const k = `${name}:${key}`;
  const hits = (memory.get(k) ?? []).filter((t) => now - t < windowSec * 1000);
  if (hits.length >= limit) {
    memory.set(k, hits);
    return false;
  }
  hits.push(now);
  memory.set(k, hits);
  if (memory.size > 5000) {
    for (const [mk, v] of memory) if (v.every((t) => now - t >= windowSec * 1000)) memory.delete(mk);
  }
  return true;
}

export async function limited(req: Request, name: string, limit: number, windowSec: number): Promise<Response | null> {
  const ok = await allow(name, clientIp(req), limit, windowSec);
  return ok ? null : jsonError(429, "Too many requests. Please slow down and try again shortly.");
}
