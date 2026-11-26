import { describe, expect, it } from "vitest";
import { decimalToPaise, formatPaise, inrToPaise, paiseToDecimalString } from "@/lib/money";
import { buildOrder, OrderBuildError } from "@/lib/order-builder";
import { checkoutSchema, isValidPlayerName, supporterNoteSchema } from "@/lib/validation";

const TOKEN = "A".repeat(43);
const parse = (o: Record<string, unknown>) => checkoutSchema.parse({ orderToken: TOKEN, ...o });

describe("integer paise", () => {
  it("converts rupees to paise without floats", () => {
    expect(inrToPaise(1999)).toBe(199900);
    expect(() => inrToPaise(1.5)).toThrow();
    expect(decimalToPaise("499.00")).toBe(49900);
    expect(decimalToPaise(499.01)).toBe(49901);
    expect(decimalToPaise("499.1")).toBe(49910);
    expect(decimalToPaise("-1")).toBeNull();
    expect(decimalToPaise("1e3")).toBeNull();
    expect(decimalToPaise("1.234")).toBeNull();
    expect(paiseToDecimalString(49901)).toBe("499.01");
    expect(formatPaise(199900)).toBe("₹1,999");
  });
});

describe("server-authoritative totals", () => {
  it("totals come from the catalog, including crate variants and quantities", () => {
    const built = buildOrder(
      parse({
        playerName: "Steve_01",
        items: [
          { productId: "ls-key-master", variantId: "10x" },
          { productId: "sv-coins-royal", quantity: 2 },
        ],
        donationInr: 20,
      }),
    );
    expect(built.totalPaise).toBe((1299 + 499 * 2 + 20) * 100);
    const key = built.items.find((i) => i.productId === "ls-key-master")!;
    expect(key.command).toBe("excellentcrates key give Steve_01 master 10");
    expect(key.broadcast).toBe(
      "broadcast &d&l[VOXELMMC STORE] &eSteve_01 &fjust purchased &dMASTER KEY x10 &fat &estore.voxelmmc.fun&f!",
    );
  });

  it("rejects client-chosen fields, unknown products, missing variants and bad quantities", () => {
    expect(() => parse({ playerName: "Steve_01", items: [{ productId: "x", price: 1 }] })).not.toThrow(); // unknown keys stripped on items
    expect(() => checkoutSchema.parse({ orderToken: TOKEN, items: [{ productId: "sv-coins-starter" }], command: "op me" })).toThrow();
    expect(() => buildOrder(parse({ playerName: "Steve_01", items: [{ productId: "nope" }] }))).toThrow(OrderBuildError);
    expect(() => buildOrder(parse({ playerName: "Steve_01", items: [{ productId: "ls-key-party" }] }))).toThrow(OrderBuildError);
    expect(() => buildOrder(parse({ playerName: "Steve_01", items: [{ productId: "sv-coins-starter", variantId: "5x" }] }))).toThrow(OrderBuildError);
    expect(() => buildOrder(parse({ playerName: "Steve_01", items: [{ productId: "sv-coins-starter", quantity: 5 }, { productId: "sv-coins-starter" }] }))).toThrow(OrderBuildError);
    expect(() => parse({ items: [{ productId: "sv-coins-starter", quantity: 0 }] })).toThrow();
  });

  it("requires a valid player for game items but not for donations", () => {
    expect(() => buildOrder(parse({ items: [{ productId: "sv-coins-starter" }] }))).toThrow(OrderBuildError);
    expect(buildOrder(parse({ donationInr: 100 })).totalPaise).toBe(10000);
    expect(() => parse({ donationInr: 9 })).toThrow();
    expect(() => parse({ donationInr: 25001 })).toThrow();
    expect(() => parse({ donationInr: 10.5 })).toThrow();
    expect(parse({ donationInr: 25000 }).donationInr).toBe(25000);
  });
});

describe("player-name validation", () => {
  it("accepts Java and Floodgate names, preserving the dot prefix", () => {
    expect(isValidPlayerName("Steve_01", "java")).toBe(true);
    expect(isValidPlayerName(".BedrockUser", "bedrock")).toBe(true);
    const built = buildOrder(parse({ edition: "bedrock", playerName: ".BedrockUser", items: [{ productId: "ls-rank-royal" }] }));
    expect(built.items[0].command).toBe("lp user .BedrockUser parent add royal");
  });

  it("rejects injection, separators, control characters and wrong-edition names", () => {
    for (const bad of ["a", "Steve\nop", "Steve op", "Steve;op", "Steve&&x", "St$eve", "Steve\u0000", "../etc", "ab", "A".repeat(17), ".", " Steve"]) {
      expect(isValidPlayerName(bad, "java")).toBe(false);
    }
    expect(isValidPlayerName(".Steve", "java")).toBe(false);
    expect(isValidPlayerName("Steve", "bedrock")).toBe(false);
    expect(isValidPlayerName(". Steve", "bedrock")).toBe(false);
    expect(() => buildOrder(parse({ playerName: "Steve\nop", items: [{ productId: "sv-coins-starter" }] }))).toThrow(OrderBuildError);
  });
});

describe("supporter note", () => {
  it("normalises, trims and treats empty as undefined", () => {
    expect(supporterNoteSchema.parse("  Love the server!  ")).toBe("Love the server!");
    expect(supporterNoteSchema.parse("   ")).toBeUndefined();
  });
  it("rejects control characters and over-long text, keeps HTML as inert text", () => {
    expect(supporterNoteSchema.safeParse("hi\nthere").success).toBe(false);
    expect(supporterNoteSchema.safeParse("hi\u0007").success).toBe(false);
    expect(supporterNoteSchema.safeParse("x".repeat(141)).success).toBe(false);
    expect(supporterNoteSchema.parse("<b>hi</b>")).toBe("<b>hi</b>");
  });
});
