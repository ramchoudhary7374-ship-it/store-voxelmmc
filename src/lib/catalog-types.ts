/** Types shared by the server catalog and the client UI. Contains no fulfillment data. */

export type ServerId = "survival" | "lifesteal";
export type CategoryId =
  | "survival-coins"
  | "survival-money"
  | "lifesteal-ranks"
  | "lifesteal-keys"
  | "lifesteal-coins"
  | "lifesteal-shards";

export type ArtKind = "chest" | "vault" | "crown" | "key" | "shard";

export interface PublicVariant {
  id: string;
  label: string;
  priceInr: number;
  qty: number;
}

export interface PublicProduct {
  id: string;
  server: ServerId;
  category: CategoryId;
  name: string;
  /** Verbatim secondary line, e.g. "7,500 + 1,500 FREE = 9,000 Total". */
  detail?: string;
  /** Verbatim label, e.g. "MOST POPULAR", "SAVE 15%", "BEST VALUE - SAVE 30%". */
  label?: string;
  priceInr: number;
  perks?: string[];
  variants?: PublicVariant[];
  art: { kind: ArtKind; tier: number };
}

export interface PublicCategory {
  id: CategoryId;
  server: ServerId;
  title: string;
  blurb?: string;
}

export interface PublicCatalog {
  categories: PublicCategory[];
  products: PublicProduct[];
  survivalBanner: string;
  donation: { presets: number[]; min: number; max: number };
}

export const DONATION_PRODUCT_ID = "support-donation";
export const DONATION_PRESETS = [20, 50, 100, 250, 500, 1000] as const;
export const DONATION_MIN_INR = 10;
export const DONATION_MAX_INR = 25000;
