"use client";

import { useSyncExternalStore } from "react";
import type { PublicCatalog, PublicProduct, PublicVariant } from "./catalog-types";

export interface CartLine {
  productId: string;
  variantId?: string;
  quantity: number;
}
export interface CartState {
  lines: CartLine[];
  donationInr?: number;
}

export const EMPTY_CART: CartState = { lines: [] };

export const lineKey = (l: Pick<CartLine, "productId" | "variantId">) => `${l.productId}::${l.variantId ?? ""}`;

export const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export function productMap(catalog: PublicCatalog): Map<string, PublicProduct> {
  return new Map(catalog.products.map((p) => [p.id, p]));
}

export function variantOf(p: PublicProduct, variantId?: string): PublicVariant | undefined {
  return p.variants?.find((v) => v.id === variantId);
}

export function unitPriceInr(p: PublicProduct, variantId?: string): number {
  return variantOf(p, variantId)?.priceInr ?? p.priceInr;
}

/** Display-only total. The server recomputes the authoritative total from its own catalog. */
export function cartTotalInr(map: Map<string, PublicProduct>, cart: CartState): number {
  let total = cart.donationInr ?? 0;
  for (const l of cart.lines) {
    const p = map.get(l.productId);
    if (p) total += unitPriceInr(p, l.variantId) * l.quantity;
  }
  return total;
}

export function cartCount(cart: CartState): number {
  return cart.lines.reduce((n, l) => n + l.quantity, 0) + (cart.donationInr ? 1 : 0);
}

export function ribbonFor(label?: string): { text: string; tone: "gold" | "amethyst" | "emerald" } | null {
  if (!label) return null;
  if (label === "MOST POPULAR") return { text: `🔥 ${label}`, tone: "gold" };
  if (label.startsWith("BEST VALUE")) return { text: `💎 ${label}`, tone: "emerald" };
  if (label.startsWith("ULTIMATE")) return { text: `👑 ${label}`, tone: "amethyst" };
  if (label.startsWith("SAVE")) return null;
  return { text: label, tone: "gold" };
}

export function isHighlight(p: PublicProduct): boolean {
  return !!p.label && !p.label.startsWith("SAVE");
}

/** 32 random bytes, base64url (43 chars). Only a hash of it is stored server-side. */
export function newOrderToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function subscribeMedia(query: string) {
  return (cb: () => void) => {
    const m = window.matchMedia(query);
    m.addEventListener("change", cb);
    return () => m.removeEventListener("change", cb);
  };
}

const FINE_Q = "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)";
const subFine = subscribeMedia(FINE_Q);
/** True only for fine pointers without reduced-motion preference (tilt/sheen are disabled otherwise). */
export function useFinePointer(): boolean {
  return useSyncExternalStore(subFine, () => window.matchMedia(FINE_Q).matches, () => false);
}

const REDUCED_Q = "(prefers-reduced-motion: reduce)";
const subReduced = subscribeMedia(REDUCED_Q);
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subReduced, () => window.matchMedia(REDUCED_Q).matches, () => false);
}
