/**
 * IMMUTABLE, SERVER-AUTHORITATIVE CATALOG.
 * Product names, prices, labels, perks and command templates are verbatim from the
 * verified VOXELMMC catalog. Never import this module from client components –
 * use getPublicCatalog() on the server and pass the result down as props.
 */
import type {
  ArtKind,
  CategoryId,
  PublicCatalog,
  PublicCategory,
  PublicProduct,
  PublicVariant,
  ServerId,
} from "./catalog-types";
import { DONATION_MAX_INR, DONATION_MIN_INR, DONATION_PRESETS } from "./catalog-types";

export interface CatalogVariant extends PublicVariant {
  /** Canonical quantity substituted for {qty}. */
  qty: number;
}

export interface CatalogProduct {
  id: string;
  server: ServerId;
  category: CategoryId;
  name: string;
  detail?: string;
  label?: string;
  priceInr: number;
  perks?: string[];
  variants?: CatalogVariant[];
  art: { kind: ArtKind; tier: number };
  /** Exact command template; only {player} and {qty} may be substituted. */
  command: string;
}

export const SURVIVAL_BANNER =
  "⚡ Spend Survival Coins in-game via /coinshop to unlock Top Ranks up to 40,000 Coins, Spawners & Crate Keys — or boost your balance with budget-friendly Survival Eco Money!";

export const BROADCAST_TEMPLATES: Record<ServerId, string> = {
  survival:
    "broadcast &6&l[VOXELMMC STORE] &e{player} &fjust purchased &6{item_name} &fat &estore.voxelmmc.fun&f!",
  lifesteal:
    "broadcast &d&l[VOXELMMC STORE] &e{player} &fjust purchased &d{item_name} &fat &estore.voxelmmc.fun&f!",
};

/** Env variable names holding the RCON endpoint for each server. Ports default to the canonical ones. */
export const RCON_CONFIG: Record<
  ServerId,
  { hostEnv: string; portEnv: string; passwordEnv: string; defaultPort: number }
> = {
  survival: {
    hostEnv: "RCON_SURVIVAL_HOST",
    portEnv: "RCON_SURVIVAL_PORT",
    passwordEnv: "RCON_SURVIVAL_PASSWORD",
    defaultPort: 19140,
  },
  lifesteal: {
    hostEnv: "RCON_LIFESTEAL_HOST",
    portEnv: "RCON_LIFESTEAL_PORT",
    passwordEnv: "RCON_LIFESTEAL_PASSWORD",
    defaultPort: 19111,
  },
};

export const CATEGORIES: PublicCategory[] = [
  { id: "survival-coins", server: "survival", title: "Survival Coins" },
  { id: "survival-money", server: "survival", title: "Survival Economy / Money" },
  { id: "lifesteal-ranks", server: "lifesteal", title: "Lifesteal Ranks" },
  { id: "lifesteal-keys", server: "lifesteal", title: "Lifesteal Crate Keys" },
  { id: "lifesteal-coins", server: "lifesteal", title: "Lifesteal Coins" },
  { id: "lifesteal-shards", server: "lifesteal", title: "Lifesteal Shards" },
];

function p(
  id: string,
  category: CategoryId,
  name: string,
  priceInr: number,
  command: string,
  art: { kind: ArtKind; tier: number },
  extra: { detail?: string; label?: string } = {},
): CatalogProduct {
  const server: ServerId = category.startsWith("survival") ? "survival" : "lifesteal";
  return { id, server, category, name, priceInr, command, art, ...extra };
}

const survivalCoins: CatalogProduct[] = [
  p("sv-coins-starter", "survival-coins", "Starter Coin Pouch", 49, "coins give {player} 3000", { kind: "chest", tier: 0 }, { detail: "3,000 Coins" }),
  p("sv-coins-warrior", "survival-coins", "Warrior Coin Bundle", 119, "coins give {player} 9000", { kind: "chest", tier: 1 }, { detail: "7,500 + 1,500 FREE = 9,000 Total", label: "SAVE 15%" }),
  p("sv-coins-knight", "survival-coins", "Knight Coin Bundle", 249, "coins give {player} 22000", { kind: "chest", tier: 2 }, { detail: "18,000 + 4,000 FREE = 22,000 Total", label: "SAVE 20%" }),
  p("sv-coins-royal", "survival-coins", "Royal Rank Mega-Pack", 499, "coins give {player} 50000", { kind: "chest", tier: 3 }, { detail: "40,000 + 10,000 FREE = 50,000 Total", label: "MOST POPULAR" }),
  p("sv-coins-mythic", "survival-coins", "Mythic Vault Bundle", 999, "coins give {player} 110000", { kind: "chest", tier: 4 }, { detail: "85,000 + 25,000 FREE = 1,10,000 Total", label: "BEST VALUE - SAVE 30%" }),
  p("sv-coins-emperor", "survival-coins", "VOXEL Emperor Treasury", 1999, "coins give {player} 275000", { kind: "chest", tier: 5 }, { detail: "2,00,000 + 75,000 FREE = 2,75,000 Total", label: "ULTIMATE - SAVE 40%" }),
];

const survivalMoney: CatalogProduct[] = [
  p("sv-eco-pocket", "survival-money", "Pocket Cash", 19, "eco give {player} 50000", { kind: "vault", tier: 0 }, { detail: "$50,000" }),
  p("sv-eco-trader", "survival-money", "Trader Stash", 49, "eco give {player} 200000", { kind: "vault", tier: 1 }, { detail: "$2,00,000", label: "POPULAR STARTER" }),
  p("sv-eco-merchant", "survival-money", "Merchant Vault", 99, "eco give {player} 600000", { kind: "vault", tier: 2 }, { detail: "$6,00,000", label: "SAVE 20%" }),
  p("sv-eco-tycoon", "survival-money", "Tycoon Reserve", 199, "eco give {player} 1500000", { kind: "vault", tier: 3 }, { detail: "$15,00,000", label: "BEST VALUE - SAVE 35%" }),
  p("sv-eco-billionaire", "survival-money", "Billionaire Empire", 499, "eco give {player} 5000000", { kind: "vault", tier: 4 }, { detail: "$50,00,000", label: "MEGA BUNDLE - SAVE 50%" }),
];

function rank(
  id: string,
  name: string,
  priceInr: number,
  group: string,
  perks: string[],
  tier: number,
  label?: string,
): CatalogProduct {
  return {
    ...p(id, "lifesteal-ranks", name, priceInr, `lp user {player} parent add ${group}`, { kind: "crown", tier }, { label }),
    perks,
  };
}

const lifestealRanks: CatalogProduct[] = [
  rank("ls-rank-seaman-plus", "SEAMAN+ Rank", 79, "seaman+", ["+2 Hearts", "2 /sethome", "/kit seaman+", "Queue Priority"], 0),
  rank("ls-rank-god", "GOD Rank", 149, "vip", ["+3 Hearts", "3 /sethome", "/kit vip", "Queue Priority"], 1),
  rank("ls-rank-captain", "CAPTAIN Rank", 249, "captain", ["+4 Hearts", "4 /sethome", "/kit captain", "/enderchest"], 2),
  rank("ls-rank-captain-plus", "CAPTAIN+ Rank", 349, "captain+", ["+5 Hearts", "5 /sethome", "/kit captain+", "/enderchest", "/craft"], 3),
  rank("ls-rank-royal", "ROYAL Rank", 499, "royal", ["+6 Hearts", "6 /sethome", "/kit royal", "/enderchest", "/craft", "/anvil"], 4, "MOST POPULAR"),
  rank("ls-rank-monarch", "MONARCH Rank", 699, "monarch", ["+8 Hearts", "8 /sethome", "/kit monarch", "3 Player Vaults"], 5),
  rank("ls-rank-faith", "FAITH Rank (TOP RANK)", 999, "faith", ["+10 Hearts", "10 /sethome", "/kit faith + All Lower Kits", "5 Player Vaults"], 6, "ULTIMATE"),
];

const BULK_LABELS = ["1x", "5x Bundle - SAVE 20%", "10x Mega Bundle - SAVE 35%"] as const;
const BULK_QTY = [1, 5, 10] as const;

function key(id: string, name: string, keyName: string, prices: [number, number, number], tier: number): CatalogProduct {
  return {
    ...p(id, "lifesteal-keys", name, prices[0], `excellentcrates key give {player} ${keyName} {qty}`, { kind: "key", tier }),
    variants: BULK_LABELS.map((label, i) => ({
      id: `${BULK_QTY[i]}x`,
      label,
      priceInr: prices[i],
      qty: BULK_QTY[i],
    })),
  };
}

const lifestealKeys: CatalogProduct[] = [
  key("ls-key-party", "PARTY KEY", "party", [49, 199, 319], 0),
  key("ls-key-steal", "STEAL KEY", "steal", [99, 399, 649], 1),
  key("ls-key-pegasus", "PEGASUS KEY", "pegasus", [149, 599, 969], 2),
  key("ls-key-master", "MASTER KEY", "master", [199, 799, 1299], 3),
  key("ls-key-monthly", "MONTHLY KEY", "monthly", [299, 1199, 1949], 4),
];

const lifestealCoins: CatalogProduct[] = [
  p("ls-coins-3000", "lifesteal-coins", "3,000 Lifesteal Coins", 49, "coins give {player} 3000", { kind: "chest", tier: 0 }),
  p("ls-coins-9500", "lifesteal-coins", "8,000 + 1,500 FREE = 9,500 Total", 119, "coins give {player} 9500", { kind: "chest", tier: 1 }, { label: "SAVE 15%" }),
  p("ls-coins-25000", "lifesteal-coins", "20,000 + 5,000 FREE = 25,000 Total", 249, "coins give {player} 25000", { kind: "chest", tier: 2 }, { label: "SAVE 25%" }),
  p("ls-coins-65000", "lifesteal-coins", "50,000 + 15,000 FREE = 65,000 Total", 499, "coins give {player} 65000", { kind: "chest", tier: 3 }, { label: "SAVE 35%" }),
];

const lifestealShards: CatalogProduct[] = [
  p("ls-shards-700", "lifesteal-shards", "700 Shards", 49, "ushards give {player} 700", { kind: "shard", tier: 0 }),
  p("ls-shards-2300", "lifesteal-shards", "2,000 + 300 FREE = 2,300 Total", 129, "ushards give {player} 2300", { kind: "shard", tier: 1 }, { label: "SAVE 15%" }),
  p("ls-shards-7500", "lifesteal-shards", "6,000 + 1,500 FREE = 7,500 Total", 349, "ushards give {player} 7500", { kind: "shard", tier: 2 }, { label: "SAVE 25%" }),
  p("ls-shards-20000", "lifesteal-shards", "15,000 + 5,000 FREE = 20,000 Total", 799, "ushards give {player} 20000", { kind: "shard", tier: 3 }, { label: "SAVE 35%" }),
];

export const CATALOG: readonly CatalogProduct[] = Object.freeze([
  ...survivalCoins,
  ...survivalMoney,
  ...lifestealRanks,
  ...lifestealKeys,
  ...lifestealCoins,
  ...lifestealShards,
]);

const BY_ID = new Map(CATALOG.map((x) => [x.id, x]));

export function findProduct(id: string): CatalogProduct | undefined {
  return BY_ID.get(id);
}

export function formatInr(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

/** Strips fulfillment data (commands, RCON mapping) – safe to serialise to the browser. */
export function getPublicCatalog(): PublicCatalog {
  const products: PublicProduct[] = CATALOG.map((c) => ({
    id: c.id,
    server: c.server,
    category: c.category,
    name: c.name,
    detail: c.detail,
    label: c.label,
    priceInr: c.priceInr,
    perks: c.perks,
    variants: c.variants?.map((v) => ({ id: v.id, label: v.label, priceInr: v.priceInr, qty: v.qty })),
    art: c.art,
  }));
  return {
    categories: CATEGORIES,
    products,
    survivalBanner: SURVIVAL_BANNER,
    donation: { presets: [...DONATION_PRESETS], min: DONATION_MIN_INR, max: DONATION_MAX_INR },
  };
}
