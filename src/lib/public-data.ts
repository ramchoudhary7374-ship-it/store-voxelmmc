import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { orderItems, orders } from "@/db/schema";

export const MCSRVSTAT_URL = "https://api.mcsrvstat.us/2/play.voxelmmc.fun";

export type ServerStatus =
  | { state: "online"; online: number; max: number }
  | { state: "offline" }
  | { state: "unavailable" };

/** Parses the mcsrvstat v2 payload. Player lists are deliberately never read or forwarded. */
export function parseServerStatus(body: unknown): ServerStatus {
  if (!body || typeof body !== "object") return { state: "unavailable" };
  const b = body as { online?: unknown; players?: { online?: unknown; max?: unknown } };
  if (b.online === true) {
    const online = b.players?.online;
    const max = b.players?.max;
    if (typeof online === "number" && Number.isFinite(online) && online >= 0) {
      return { state: "online", online: Math.floor(online), max: typeof max === "number" && max >= 0 ? Math.floor(max) : 0 };
    }
    return { state: "unavailable" };
  }
  if (b.online === false) return { state: "offline" };
  return { state: "unavailable" };
}

export async function fetchServerStatus(): Promise<ServerStatus> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6_000);
  try {
    const res = await fetch(MCSRVSTAT_URL, { signal: ctrl.signal, next: { revalidate: 30 } });
    if (!res.ok) return { state: "unavailable" };
    return parseServerStatus(await res.json());
  } catch {
    return { state: "unavailable" };
  } finally {
    clearTimeout(timer);
  }
}

export interface RecentOrder {
  name: string;
  items: string[];
  extra: number;
  paidAt: string;
}

export const ANON_LABEL = "Anonymous Supporter";

export function publicName(playerName: string | null, consent: boolean): string {
  return consent && playerName ? playerName : ANON_LABEL;
}

/** Only real, verified-paid orders. Names are shown only with explicit consent. No ids, notes or payment data. */
export async function getRecentOrders(limit = 10): Promise<RecentOrder[]> {
  const rows = await db
    .select({
      id: orders.id,
      playerName: orders.playerName,
      consent: orders.publicDisplayConsent,
      paidAt: orders.paidAt,
    })
    .from(orders)
    .where(and(eq(orders.paymentStatus, "paid")))
    .orderBy(desc(orders.paidAt))
    .limit(limit);
  if (rows.length === 0) return [];
  const items = await db
    .select({ orderId: orderItems.orderId, name: orderItems.productName })
    .from(orderItems)
    .where(inArray(orderItems.orderId, rows.map((r) => r.id)));
  return rows.map((r) => {
    const names = items.filter((i) => i.orderId === r.id).map((i) => i.name);
    return {
      name: publicName(r.playerName, r.consent),
      items: names.slice(0, 2),
      extra: Math.max(0, names.length - 2),
      paidAt: (r.paidAt ?? new Date()).toISOString(),
    };
  });
}

export interface Supporter {
  rank: number;
  name: string;
  anonymous: boolean;
  totalPaise: number;
}

export interface SupporterOrder {
  id: string;
  playerName: string | null;
  consent: boolean;
  totalPaise: number;
}

/** Pure aggregation (tested): groups by player, names only if every order consented. */
export function aggregateSupporters(rows: SupporterOrder[], top = 3): Supporter[] {
  const groups = new Map<string, { name: string | null; allConsent: boolean; total: number }>();
  for (const r of rows) {
    const key = r.playerName ? `p:${r.playerName.toLowerCase()}` : `o:${r.id}`;
    const g = groups.get(key) ?? { name: r.playerName, allConsent: true, total: 0 };
    g.allConsent = g.allConsent && r.consent;
    g.total += r.totalPaise;
    groups.set(key, g);
  }
  return [...groups.values()]
    .sort((a, b) => b.total - a.total)
    .slice(0, top)
    .map((g, i) => {
      const named = g.allConsent && !!g.name;
      return { rank: i + 1, name: named ? (g.name as string) : ANON_LABEL, anonymous: !named, totalPaise: g.total };
    });
}

/** Top supporters for the current calendar month (IST), from verified-paid orders only. */
export async function getTopSupporters(): Promise<Supporter[]> {
  const rows = await db
    .select({
      id: orders.id,
      playerName: orders.playerName,
      consent: orders.publicDisplayConsent,
      totalPaise: orders.totalPaise,
    })
    .from(orders)
    .where(
      and(
        eq(orders.paymentStatus, "paid"),
        sql`(${orders.paidAt} at time zone 'Asia/Kolkata') >= date_trunc('month', now() at time zone 'Asia/Kolkata')`,
      ),
    );
  return aggregateSupporters(rows);
}
