import { describe, expect, it } from "vitest";
import { aggregateSupporters, ANON_LABEL, parseServerStatus, publicName } from "@/lib/public-data";

describe("server status parsing", () => {
  it("reports real online counts only", () => {
    expect(parseServerStatus({ online: true, players: { online: 12, max: 100, list: ["secret"] } })).toEqual({ state: "online", online: 12, max: 100 });
    expect(parseServerStatus({ online: false })).toEqual({ state: "offline" });
  });
  it("never claims online when the payload is missing or malformed", () => {
    expect(parseServerStatus(null)).toEqual({ state: "unavailable" });
    expect(parseServerStatus({})).toEqual({ state: "unavailable" });
    expect(parseServerStatus({ online: true })).toEqual({ state: "unavailable" });
    expect(parseServerStatus({ online: true, players: { online: "5" } })).toEqual({ state: "unavailable" });
  });
});

describe("public names and supporters", () => {
  it("requires explicit consent to show a name", () => {
    expect(publicName("Steve_01", true)).toBe("Steve_01");
    expect(publicName("Steve_01", false)).toBe(ANON_LABEL);
    expect(publicName(null, true)).toBe(ANON_LABEL);
  });
  it("returns an empty list when there are no eligible orders", () => {
    expect(aggregateSupporters([])).toEqual([]);
  });
  it("aggregates by player, hides names without full consent and ranks by total", () => {
    const res = aggregateSupporters([
      { id: "1", playerName: "Alex", consent: true, totalPaise: 10000 },
      { id: "2", playerName: "alex", consent: true, totalPaise: 5000 },
      { id: "3", playerName: "Bob", consent: false, totalPaise: 40000 },
      { id: "4", playerName: null, consent: true, totalPaise: 2000 },
      { id: "5", playerName: "Cy", consent: true, totalPaise: 1000 },
    ]);
    expect(res.map((r) => [r.rank, r.name, r.totalPaise])).toEqual([
      [1, ANON_LABEL, 40000],
      [2, "Alex", 15000],
      [3, ANON_LABEL, 2000],
    ]);
  });
});
