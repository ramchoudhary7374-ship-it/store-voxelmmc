import { describe, expect, it } from "vitest";
import { BROADCAST_TEMPLATES, CATALOG, findProduct, getPublicCatalog, SURVIVAL_BANNER } from "@/lib/catalog";

const price = (id: string) => findProduct(id)?.priceInr;

describe("canonical catalog", () => {
  it("has the exact Survival coin products, prices, labels and commands", () => {
    const rows: [string, string, number, string, string | undefined][] = [
      ["Starter Coin Pouch", "sv-coins-starter", 49, "coins give {player} 3000", undefined],
      ["Warrior Coin Bundle", "sv-coins-warrior", 119, "coins give {player} 9000", "SAVE 15%"],
      ["Knight Coin Bundle", "sv-coins-knight", 249, "coins give {player} 22000", "SAVE 20%"],
      ["Royal Rank Mega-Pack", "sv-coins-royal", 499, "coins give {player} 50000", "MOST POPULAR"],
      ["Mythic Vault Bundle", "sv-coins-mythic", 999, "coins give {player} 110000", "BEST VALUE - SAVE 30%"],
      ["VOXEL Emperor Treasury", "sv-coins-emperor", 1999, "coins give {player} 275000", "ULTIMATE - SAVE 40%"],
    ];
    for (const [name, id, priceInr, command, label] of rows) {
      const p = findProduct(id)!;
      expect(p.name).toBe(name);
      expect(p.priceInr).toBe(priceInr);
      expect(p.command).toBe(command);
      expect(p.label).toBe(label);
      expect(p.server).toBe("survival");
    }
    expect(findProduct("sv-coins-mythic")!.detail).toBe("85,000 + 25,000 FREE = 1,10,000 Total");
  });

  it("has the exact Survival money products", () => {
    expect(price("sv-eco-pocket")).toBe(19);
    expect(findProduct("sv-eco-trader")!.label).toBe("POPULAR STARTER");
    expect(findProduct("sv-eco-billionaire")!.label).toBe("MEGA BUNDLE - SAVE 50%");
    expect(findProduct("sv-eco-billionaire")!.command).toBe("eco give {player} 5000000");
    expect(findProduct("sv-eco-tycoon")!.detail).toBe("$15,00,000");
  });

  it("maps every product to the right server", () => {
    for (const p of CATALOG) {
      expect(p.server).toBe(p.category.startsWith("survival") ? "survival" : "lifesteal");
    }
  });

  it("has exact Lifesteal ranks with explicit LuckPerms groups", () => {
    const expected: [string, string, number, string, string[]][] = [
      ["SEAMAN+ Rank", "seaman+", 79, "ls-rank-seaman-plus", ["+2 Hearts", "2 /sethome", "/kit seaman+", "Queue Priority"]],
      ["GOD Rank", "vip", 149, "ls-rank-god", ["+3 Hearts", "3 /sethome", "/kit vip", "Queue Priority"]],
      ["CAPTAIN Rank", "captain", 249, "ls-rank-captain", ["+4 Hearts", "4 /sethome", "/kit captain", "/enderchest"]],
      ["CAPTAIN+ Rank", "captain+", 349, "ls-rank-captain-plus", ["+5 Hearts", "5 /sethome", "/kit captain+", "/enderchest", "/craft"]],
      ["ROYAL Rank", "royal", 499, "ls-rank-royal", ["+6 Hearts", "6 /sethome", "/kit royal", "/enderchest", "/craft", "/anvil"]],
      ["MONARCH Rank", "monarch", 699, "ls-rank-monarch", ["+8 Hearts", "8 /sethome", "/kit monarch", "3 Player Vaults"]],
      ["FAITH Rank (TOP RANK)", "faith", 999, "ls-rank-faith", ["+10 Hearts", "10 /sethome", "/kit faith + All Lower Kits", "5 Player Vaults"]],
    ];
    for (const [name, group, priceInr, id, perks] of expected) {
      const p = findProduct(id)!;
      expect(p.name).toBe(name);
      expect(p.priceInr).toBe(priceInr);
      expect(p.command).toBe(`lp user {player} parent add ${group}`);
      expect(p.perks).toEqual(perks);
      expect(p.server).toBe("lifesteal");
    }
    expect(findProduct("ls-rank-royal")!.label).toBe("MOST POPULAR");
    expect(findProduct("ls-rank-faith")!.label).toBe("ULTIMATE");
  });

  it("has crate keys with exact variants, prices, labels and qty-driven command templates", () => {
    const keys: [string, string, [number, number, number]][] = [
      ["PARTY KEY", "party", [49, 199, 319]],
      ["STEAL KEY", "steal", [99, 399, 649]],
      ["PEGASUS KEY", "pegasus", [149, 599, 969]],
      ["MASTER KEY", "master", [199, 799, 1299]],
      ["MONTHLY KEY", "monthly", [299, 1199, 1949]],
    ];
    for (const [name, slug, prices] of keys) {
      const p = CATALOG.find((x) => x.name === name)!;
      expect(p.command).toBe(`excellentcrates key give {player} ${slug} {qty}`);
      expect(p.variants!.map((v) => v.label)).toEqual(["1x", "5x Bundle - SAVE 20%", "10x Mega Bundle - SAVE 35%"]);
      expect(p.variants!.map((v) => v.qty)).toEqual([1, 5, 10]);
      expect(p.variants!.map((v) => v.priceInr)).toEqual(prices);
    }
  });

  it("has Lifesteal coins and shards exactly", () => {
    expect(CATALOG.filter((p) => p.category === "lifesteal-coins").map((p) => [p.name, p.priceInr, p.command, p.label])).toEqual([
      ["3,000 Lifesteal Coins", 49, "coins give {player} 3000", undefined],
      ["8,000 + 1,500 FREE = 9,500 Total", 119, "coins give {player} 9500", "SAVE 15%"],
      ["20,000 + 5,000 FREE = 25,000 Total", 249, "coins give {player} 25000", "SAVE 25%"],
      ["50,000 + 15,000 FREE = 65,000 Total", 499, "coins give {player} 65000", "SAVE 35%"],
    ]);
    expect(CATALOG.filter((p) => p.category === "lifesteal-shards").map((p) => [p.name, p.priceInr, p.command, p.label])).toEqual([
      ["700 Shards", 49, "ushards give {player} 700", undefined],
      ["2,000 + 300 FREE = 2,300 Total", 129, "ushards give {player} 2300", "SAVE 15%"],
      ["6,000 + 1,500 FREE = 7,500 Total", 349, "ushards give {player} 7500", "SAVE 25%"],
      ["15,000 + 5,000 FREE = 20,000 Total", 799, "ushards give {player} 20000", "SAVE 35%"],
    ]);
  });

  it("keeps verbatim banner and broadcast templates", () => {
    expect(SURVIVAL_BANNER).toBe(
      "⚡ Spend Survival Coins in-game via /coinshop to unlock Top Ranks up to 40,000 Coins, Spawners & Crate Keys — or boost your balance with budget-friendly Survival Eco Money!",
    );
    expect(BROADCAST_TEMPLATES.survival).toBe(
      "broadcast &6&l[VOXELMMC STORE] &e{player} &fjust purchased &6{item_name} &fat &estore.voxelmmc.fun&f!",
    );
    expect(BROADCAST_TEMPLATES.lifesteal).toBe(
      "broadcast &d&l[VOXELMMC STORE] &e{player} &fjust purchased &d{item_name} &fat &estore.voxelmmc.fun&f!",
    );
  });

  it("never leaks commands or RCON mapping in the public catalog", () => {
    const json = JSON.stringify(getPublicCatalog());
    expect(json).not.toMatch(/coins give|eco give|lp user|ushards give|excellentcrates|RCON|broadcast/);
  });
});
