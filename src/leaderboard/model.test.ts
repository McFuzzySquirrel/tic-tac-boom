import { describe, expect, it } from "vitest";

import {
  computeWinRate,
  formatPercent,
  rankEntries,
  totalPlays,
  type LeaderboardEntry,
} from "./model";
import type { LedgerEntry } from "./store";

function entry(overrides: Partial<LeaderboardEntry> & { name: string }): LeaderboardEntry {
  return {
    plays: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    blownUp: 0,
    bombsSurvived: 0,
    ...overrides,
  };
}

function names(rows: readonly { name: string }[]): string[] {
  return rows.map((row) => row.name);
}

describe("computeWinRate", () => {
  it("reports zero for an alias with no plays instead of dividing by zero", () => {
    expect(computeWinRate({ wins: 0, plays: 0 })).toBe(0);
  });

  it("computes a percentage rounded to one decimal place", () => {
    expect(computeWinRate({ wins: 3, plays: 4 })).toBe(75);
    expect(computeWinRate({ wins: 1, plays: 3 })).toBe(33.3);
    expect(computeWinRate({ wins: 2, plays: 3 })).toBe(66.7);
    expect(computeWinRate({ wins: 1, plays: 6 })).toBe(16.7);
  });

  it("reports zero when there are plays but no wins", () => {
    expect(computeWinRate({ wins: 0, plays: 5 })).toBe(0);
  });
});

describe("formatPercent", () => {
  it("always renders exactly one decimal place", () => {
    expect(formatPercent(0)).toBe("0.0%");
    expect(formatPercent(12)).toBe("12.0%");
    expect(formatPercent(33.3)).toBe("33.3%");
    expect(formatPercent(100)).toBe("100.0%");
  });

  it("rounds an unrounded rate to one decimal place", () => {
    expect(formatPercent((2 / 3) * 100)).toBe("66.7%");
    expect(formatPercent(66.64)).toBe("66.6%");
    expect(formatPercent(66.65)).toBe("66.7%");
  });
});

describe("rankEntries ordering", () => {
  it("prefers more wins even when the win rate is lower", () => {
    const rows = rankEntries([
      entry({ name: "Perfect", plays: 2, wins: 2 }),
      entry({ name: "Battler", plays: 10, wins: 3, losses: 7 }),
    ]);

    expect(names(rows)).toEqual(["Battler", "Perfect"]);
  });

  it("orders equal wins by the higher win rate", () => {
    const rows = rankEntries([
      entry({ name: "Half", plays: 4, wins: 2, losses: 2 }),
      entry({ name: "Sharp", plays: 3, wins: 2, losses: 1 }),
    ]);

    expect(names(rows)).toEqual(["Sharp", "Half"]);
  });

  it("compares the exact rate, not the rounded percentage", () => {
    const rows = rankEntries([
      entry({ name: "DisplayedLower", plays: 3001, wins: 2000, losses: 1001 }),
      entry({ name: "SlightlyBetter", plays: 3000, wins: 2000, losses: 1000 }),
    ]);

    expect(rows.map((row) => row.winRate)).toEqual([66.7, 66.6]);
    expect(names(rows)).toEqual(["SlightlyBetter", "DisplayedLower"]);
  });

  it("breaks wins-and-rate ties by case-insensitive alias ascending", () => {
    const rows = rankEntries([
      entry({ name: "charlie", plays: 2, wins: 1, losses: 1 }),
      entry({ name: "Bravo", plays: 2, wins: 1, losses: 1 }),
      entry({ name: "alpha", plays: 2, wins: 1, losses: 1 }),
    ]);

    expect(names(rows)).toEqual(["alpha", "Bravo", "charlie"]);
  });

  it("compares names case-insensitively across different spellings", () => {
    const rows = rankEntries([
      entry({ name: "ZED", plays: 1, wins: 1 }),
      entry({ name: "amy", plays: 1, wins: 1 }),
      entry({ name: "Bea", plays: 1, wins: 1 }),
    ]);

    expect(names(rows)).toEqual(["amy", "Bea", "ZED"]);
  });

  it("orders zero-play aliases last and by alias for equal records", () => {
    const rows = rankEntries([
      entry({ name: "Newcomer" }),
      entry({ name: "Winner", plays: 1, wins: 1 }),
      entry({ name: "AlsoNew" }),
    ]);

    expect(names(rows)).toEqual(["Winner", "AlsoNew", "Newcomer"]);
    expect(rows.slice(1).map((row) => row.winRate)).toEqual([0, 0]);
  });
});

describe("rankEntries ranks and immutability", () => {
  it("assigns contiguous ranks 1..n following the sorted order", () => {
    const rows = rankEntries([
      entry({ name: "First", plays: 4, wins: 3, losses: 1 }),
      entry({ name: "Second", plays: 4, wins: 2, draws: 2 }),
      entry({ name: "Third", plays: 4, wins: 1, losses: 3 }),
      entry({ name: "Fourth", plays: 4, wins: 0, losses: 4 }),
    ]);

    expect(rows.map((row) => row.rank)).toEqual([1, 2, 3, 4]);
  });

  it("keeps every counter and adds the derived fields", () => {
    const source = entry({
      name: "Alice",
      plays: 3,
      wins: 2,
      draws: 1,
      losses: 0,
      blownUp: 4,
      bombsSurvived: 5,
    });

    const [row] = rankEntries([source]);

    expect(row).toEqual({
      ...source,
      rank: 1,
      winRate: 66.7,
    });
  });

  it("does not mutate the input array or its entries", () => {
    const first = Object.freeze(entry({ name: "First", plays: 2, wins: 1, losses: 1 }));
    const second = Object.freeze(entry({ name: "Second", plays: 3, wins: 3 }));
    const input = Object.freeze([first, second]);

    const rows = rankEntries(input);

    expect(input).toEqual([first, second]);
    expect(input[0]).toBe(first);
    expect(input[1]).toBe(second);
    expect(rows).not.toBe(input);
    expect(rows[0]).not.toBe(second);
    expect(names(input)).toEqual(["First", "Second"]);
  });

  it("returns an empty list for an empty ledger", () => {
    expect(rankEntries([])).toEqual([]);
  });

  it("accepts ledger entries from the store contract", () => {
    const ledger: LedgerEntry[] = [
      entry({ name: "StoreShape", plays: 2, wins: 2 }),
    ];

    expect(rankEntries(ledger)).toMatchObject([
      { name: "StoreShape", rank: 1, winRate: 100 },
    ]);
  });
});

describe("totalPlays", () => {
  it("sums plays across every entry, including zero-play aliases", () => {
    const entries = [
      entry({ name: "A", plays: 3, wins: 1, draws: 1, losses: 1 }),
      entry({ name: "B", plays: 0 }),
      entry({ name: "C", plays: 7, wins: 2, draws: 2, losses: 3 }),
    ];

    expect(totalPlays(entries)).toBe(10);
  });

  it("returns zero for an empty ledger", () => {
    expect(totalPlays([])).toBe(0);
  });
});
