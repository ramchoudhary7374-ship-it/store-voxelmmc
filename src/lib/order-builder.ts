import { BROADCAST_TEMPLATES, findProduct } from "./catalog";
import type { CatalogProduct, CatalogVariant } from "./catalog";
import { DONATION_PRODUCT_ID, type ServerId } from "./catalog-types";
import { inrToPaise } from "./money";
import { isValidPlayerName, playerNameError, type CheckoutInput } from "./validation";

export class OrderBuildError extends Error {}

export interface BuiltItem {
  productId: string;
  variantId: string | null;
  name: string;
  /** Name used in the in-game broadcast. */
  itemName: string;
  serverId: ServerId | null;
  unitPricePaise: number;
  quantity: number;
  /** Rendered command per unit (null for donations). */
  command: string | null;
  broadcast: string | null;
}

export interface BuiltOrder {
  items: BuiltItem[];
  totalPaise: number;
  hasGameItems: boolean;
  playerName: string | null;
}

/** Substitutes only the approved placeholders. Unknown placeholders are left untouched. */
export function fillTemplate(template: string, values: Record<string, string>): string {
  return template.replace(/\{(player|qty|item_name)\}/g, (m, k: string) => (k in values ? values[k] : m));
}

export function renderCommand(product: CatalogProduct, variant: CatalogVariant | undefined, player: string): string {
  return fillTemplate(product.command, { player, qty: String(variant?.qty ?? 1) });
}

export function itemNameFor(product: CatalogProduct, variant?: CatalogVariant): string {
  return variant ? `${product.name} x${variant.qty}` : product.name;
}

export function renderBroadcast(server: ServerId, player: string, itemName: string): string {
  return fillTemplate(BROADCAST_TEMPLATES[server], { player, item_name: itemName });
}

/**
 * Rebuilds an order purely from the canonical catalog. Client input only selects
 * product / variant IDs; prices, commands and servers always come from the server.
 */
export function buildOrder(input: CheckoutInput): BuiltOrder {
  const merged = new Map<string, { productId: string; variantId?: string; quantity: number }>();
  for (const line of input.items) {
    const k = `${line.productId}::${line.variantId ?? ""}`;
    const prev = merged.get(k);
    const quantity = (prev?.quantity ?? 0) + line.quantity;
    if (quantity > 5) throw new OrderBuildError("You can buy at most 5 of the same item per order.");
    merged.set(k, { productId: line.productId, variantId: line.variantId, quantity });
  }

  const hasGameItems = merged.size > 0;
  const player = input.playerName?.trim() || null;
  if (hasGameItems) {
    if (!player) throw new OrderBuildError("Enter your in-game account name for in-game items.");
    if (!isValidPlayerName(player, input.edition)) throw new OrderBuildError(playerNameError(input.edition));
  } else if (player && !isValidPlayerName(player, input.edition)) {
    throw new OrderBuildError(playerNameError(input.edition));
  }

  const items: BuiltItem[] = [];
  for (const line of merged.values()) {
    if (line.productId === DONATION_PRODUCT_ID) throw new OrderBuildError("Unknown product.");
    const product = findProduct(line.productId);
    if (!product) throw new OrderBuildError("One of the items in your cart is no longer available.");
    let variant: CatalogVariant | undefined;
    if (product.variants) {
      variant = product.variants.find((v) => v.id === line.variantId);
      if (!variant) throw new OrderBuildError(`Choose a bundle size for ${product.name}.`);
    } else if (line.variantId) {
      throw new OrderBuildError("Invalid item option.");
    }
    const itemName = itemNameFor(product, variant);
    items.push({
      productId: product.id,
      variantId: variant?.id ?? null,
      name: itemName,
      itemName,
      serverId: product.server,
      unitPricePaise: inrToPaise(variant?.priceInr ?? product.priceInr),
      quantity: line.quantity,
      command: renderCommand(product, variant, player as string),
      broadcast: renderBroadcast(product.server, player as string, itemName),
    });
  }

  if (input.donationInr !== undefined) {
    items.push({
      productId: DONATION_PRODUCT_ID,
      variantId: null,
      name: "Support & Donate",
      itemName: "Support & Donate",
      serverId: null,
      unitPricePaise: inrToPaise(input.donationInr),
      quantity: 1,
      command: null,
      broadcast: null,
    });
  }

  const totalPaise = items.reduce((sum, i) => sum + i.unitPricePaise * i.quantity, 0);
  return { items, totalPaise, hasGameItems, playerName: player };
}
