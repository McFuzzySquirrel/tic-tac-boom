import { describe, expect, it } from "vitest";

import type { MatchResult } from "../game/match";
import {
  LEDGER_STORAGE_KEY,
  SETTINGS_STORAGE_KEY,
  STORAGE_UNAVAILABLE_REASON,
  STORAGE_WRITE_FAILED_REASON,
  applyMatchResult,
  createLedgerStore,
  type LedgerEntry,
  type LedgerStorage,
} from "./store";

class MemoryStorage implements LedgerStorage {
  readonly values = new Map<string, string>();
  writes = 0;
  failReads = false;
  failWrites = false;

  getItem(key: string): string | null {
    if (this.failReads) {
      throw new Error("storage read blocked");
    }
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    if (this.failWrites) {
      throw new Error("QuotaExceededError");
    }
    this.writes += 1;
    this.values.set(key, value);
  }

  seed(key: string, value: string): void {
    this.values.set(key, value);
  }
}

function makeResult(overrides: Partial<MatchResult> = {}): MatchResult {
  return {
    aliasX: "Alice",
    aliasO: "Bob",
    outcome: "X",
    detonations: [],
    bombStats: {
      X: { blownUp: 0, survived: 0 },
      O: { blownUp: 0, survived: 0 },
    },
    ...overrides,
  };
}

function entry(overrides: Partial<LedgerEntry> = {}): LedgerEntry {
  return {
    name: "Alice",
    plays: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    blownUp: 0,
    bombsSurvived: 0,
    ...overrides,
  };
}

function storedLedger(entries: LedgerEntry[], slots = { X: "", O: "" }): string {
  return JSON.stringify({ schemaVersion: 1, aliases: entries, slots });
}

function expectBalanced(entries: readonly LedgerEntry[]): void {
  for (const current of entries) {
    expect(current.wins + current.draws + current.losses).toBe(current.plays);
  }
}

describe("ledger store load", () => {
  it("starts with an empty ledger when nothing is stored", () => {
    const storage = new MemoryStorage();
    const store = createLedgerStore(storage);

    expect(store.load()).toEqual({
      status: "ok",
      ledger: { entries: [], slots: { X: "", O: "" } },
    });
  });

  it("reads aggregates and both alias slots from the ledger key", () => {
    const storage = new MemoryStorage();
    const alice = entry({ plays: 3, wins: 2, losses: 1, blownUp: 1, bombsSurvived: 4 });
    storage.seed(LEDGER_STORAGE_KEY, storedLedger([alice], { X: "Alice", O: "Bob" }));

    const loaded = createLedgerStore(storage).load();

    expect(loaded.status).toBe("ok");
    expect(loaded.ledger.entries).toEqual([alice]);
    expect(loaded.ledger.slots).toEqual({ X: "Alice", O: "Bob" });
  });

  it.each([
    {
      label: "malformed JSON",
      payload: "{",
      reason: /could not be read/i,
    },
    {
      label: "a wrong schemaVersion",
      payload: JSON.stringify({ schemaVersion: 2, aliases: [], slots: { X: "", O: "" } }),
      reason: /unsupported version/i,
    },
    {
      label: "a non-array aliases field",
      payload: JSON.stringify({ schemaVersion: 1, aliases: {}, slots: { X: "", O: "" } }),
      reason: /no alias list/i,
    },
    {
      label: "non-integer counters",
      payload: storedLedger([{ ...entry(), wins: 1.5 }]),
      reason: /invalid alias record/i,
    },
    {
      label: "a win/draw/loss sum that does not match plays",
      payload: storedLedger([entry({ plays: 3, wins: 2 })]),
      reason: /invalid alias record/i,
    },
    {
      label: "duplicate names after case folding",
      payload: storedLedger([entry({ name: "Sam" }), entry({ name: "sam" })]),
      reason: /invalid alias record/i,
    },
  ])("resets $label to an empty ledger with a notice", ({ payload, reason }) => {
    const storage = new MemoryStorage();
    storage.seed(LEDGER_STORAGE_KEY, payload);

    const loaded = createLedgerStore(storage).load();

    expect(loaded.status).toBe("reset");
    if (loaded.status !== "reset") {
      throw new Error("expected a reset result");
    }
    expect(loaded.ledger).toEqual({ entries: [], slots: { X: "", O: "" } });
    expect(loaded.reason).toMatch(reason);
    // A failed parse never rewrites the stored bytes.
    expect(storage.values.get(LEDGER_STORAGE_KEY)).toBe(payload);
    expect(storage.writes).toBe(0);
  });

  it("reports unreadable storage as a reset instead of throwing", () => {
    const storage = new MemoryStorage();
    storage.failReads = true;

    const loaded = createLedgerStore(storage).load();

    expect(loaded.status).toBe("reset");
    if (loaded.status !== "reset") {
      throw new Error("expected a reset result");
    }
    expect(loaded.reason).toBe(STORAGE_UNAVAILABLE_REASON);
    expect(loaded.ledger.entries).toEqual([]);
  });

  it("reports missing local storage as a reset instead of throwing", () => {
    const loaded = createLedgerStore(null).load();

    expect(loaded.status).toBe("reset");
    if (loaded.status !== "reset") {
      throw new Error("expected a reset result");
    }
    expect(loaded.reason).toContain("not being saved");
  });
});

describe("recordMatch aggregation", () => {
  it("awards a win to X and a loss to O with one play each", () => {
    const storage = new MemoryStorage();
    const store = createLedgerStore(storage);

    const written = store.recordMatch(makeResult());

    expect(written.ok).toBe(true);
    const entries = store.load().ledger.entries;
    expect(entries).toEqual([
      entry({ name: "Alice", plays: 1, wins: 1 }),
      entry({ name: "Bob", plays: 1, losses: 1 }),
    ]);
    expectBalanced(entries);
  });

  it("awards a win to O and a loss to X", () => {
    const store = createLedgerStore(new MemoryStorage());

    store.recordMatch(makeResult({ outcome: "O" }));

    expect(store.load().ledger.entries).toEqual([
      entry({ name: "Alice", plays: 1, losses: 1 }),
      entry({ name: "Bob", plays: 1, wins: 1 }),
    ]);
  });

  it("awards a draw to both players", () => {
    const store = createLedgerStore(new MemoryStorage());

    store.recordMatch(makeResult({ outcome: "draw" }));

    expect(store.load().ledger.entries).toEqual([
      entry({ name: "Alice", plays: 1, draws: 1 }),
      entry({ name: "Bob", plays: 1, draws: 1 }),
    ]);
  });

  it("applies each player's bomb counters without recalculating them", () => {
    const store = createLedgerStore(new MemoryStorage());
    const result = makeResult({
      detonations: [
        { square: 0, outcome: "hit", mark: "X" },
        { square: 4, outcome: "hit", mark: "X" },
        { square: 8, outcome: "fizzle" },
      ],
      bombStats: {
        X: { blownUp: 2, survived: 1 },
        O: { blownUp: 0, survived: 2 },
      },
    });

    store.recordMatch(result);

    expect(store.load().ledger.entries).toEqual([
      entry({ name: "Alice", plays: 1, wins: 1, blownUp: 2, bombsSurvived: 1 }),
      entry({ name: "Bob", plays: 1, losses: 1, blownUp: 0, bombsSurvived: 2 }),
    ]);
  });

  it("adds to existing aggregates and leaves other aliases untouched", () => {
    const storage = new MemoryStorage();
    storage.seed(
      LEDGER_STORAGE_KEY,
      storedLedger(
        [
          entry({ name: "Alice", plays: 2, wins: 1, losses: 1, blownUp: 1, bombsSurvived: 3 }),
          entry({ name: "Carol", plays: 4, wins: 2, draws: 1, losses: 1 }),
        ],
        { X: "Carol", O: "Alice" },
      ),
    );
    const store = createLedgerStore(storage);
    const result = makeResult({
      bombStats: {
        X: { blownUp: 1, survived: 0 },
        O: { blownUp: 0, survived: 1 },
      },
    });

    store.recordMatch(result);

    expect(store.load().ledger.entries).toEqual([
      entry({ name: "Alice", plays: 3, wins: 2, losses: 1, blownUp: 2, bombsSurvived: 3 }),
      entry({ name: "Carol", plays: 4, wins: 2, draws: 1, losses: 1 }),
      entry({ name: "Bob", plays: 1, losses: 1, bombsSurvived: 1 }),
    ]);
  });

  it("compares aliases case-insensitively and keeps the first display spelling", () => {
    const store = createLedgerStore(new MemoryStorage());

    store.recordMatch(makeResult({ aliasX: "Sam", aliasO: "Ada" }));
    store.recordMatch(makeResult({ aliasX: "Ada", aliasO: "sam", outcome: "draw" }));

    const entries = store.load().ledger.entries;
    expect(entries).toEqual([
      entry({ name: "Sam", plays: 2, wins: 1, draws: 1 }),
      entry({ name: "Ada", plays: 2, losses: 1, draws: 1 }),
    ]);
  });

  it("writes exactly the ledger schema under the ledger key and nothing else", () => {
    const storage = new MemoryStorage();
    const store = createLedgerStore(storage);

    store.recordMatch(makeResult());

    expect(storage.writes).toBe(1);
    expect([...storage.values.keys()]).toEqual([LEDGER_STORAGE_KEY]);
    expect(storage.values.has(SETTINGS_STORAGE_KEY)).toBe(false);
    expect(JSON.parse(storage.values.get(LEDGER_STORAGE_KEY) ?? "")).toEqual({
      schemaVersion: 1,
      aliases: [
        entry({ name: "Alice", plays: 1, wins: 1 }),
        entry({ name: "Bob", plays: 1, losses: 1 }),
      ],
      slots: { X: "Alice", O: "Bob" },
    });
  });

  it("keeps the arithmetic invariant when the same match is recorded twice", () => {
    const store = createLedgerStore(new MemoryStorage());
    const result = makeResult();

    store.recordMatch(result);
    store.recordMatch(result);

    const entries = store.load().ledger.entries;
    expect(entries[0]?.plays).toBe(2);
    expect(entries[0]?.wins).toBe(2);
    expectBalanced(entries);
  });

  it("does not mutate the entries passed to the pure aggregation", () => {
    const existing = [entry({ name: "Alice", plays: 2, wins: 1, losses: 1 })];
    const snapshot = structuredClone(existing);

    const next = applyMatchResult(existing, makeResult({ outcome: "draw" }));

    expect(existing).toEqual(snapshot);
    expect(next).not.toBe(existing);
    expect(next[0]).toEqual(entry({ name: "Alice", plays: 3, wins: 1, draws: 1, losses: 1 }));
  });
});

describe("recordMatch storage failures", () => {
  it("returns a typed failure and keeps stored data when the write is rejected", () => {
    const storage = new MemoryStorage();
    const store = createLedgerStore(storage);
    store.recordMatch(makeResult());
    const before = storage.values.get(LEDGER_STORAGE_KEY);

    storage.failWrites = true;
    const failed = store.recordMatch(makeResult({ outcome: "draw" }));

    expect(failed).toEqual({ ok: false, reason: STORAGE_WRITE_FAILED_REASON });
    expect(storage.values.get(LEDGER_STORAGE_KEY)).toBe(before);
    expect(store.load().ledger.entries[0]?.plays).toBe(1);
  });

  it("reports unavailable storage instead of throwing", () => {
    const store = createLedgerStore(null);

    const write = store.recordMatch(makeResult());
    const saved = store.saveSlots({ X: "Alice", O: "Bob" });

    expect(write).toEqual({ ok: false, reason: STORAGE_UNAVAILABLE_REASON });
    expect(saved).toEqual({ ok: false, reason: STORAGE_UNAVAILABLE_REASON });
  });

  it("does not overwrite stored data when the read before a write fails", () => {
    const storage = new MemoryStorage();
    const store = createLedgerStore(storage);
    store.recordMatch(makeResult());
    const before = storage.values.get(LEDGER_STORAGE_KEY);

    storage.failReads = true;
    const failed = store.recordMatch(makeResult());

    expect(failed.ok).toBe(false);
    expect(storage.values.get(LEDGER_STORAGE_KEY)).toBe(before);
  });
});

describe("saveSlots", () => {
  it("persists both remembered aliases while keeping the aggregates", () => {
    const storage = new MemoryStorage();
    const store = createLedgerStore(storage);
    store.recordMatch(makeResult());

    const saved = store.saveSlots({ X: "Alice", O: "Bob" });

    expect(saved.ok).toBe(true);
    expect(store.load().ledger).toEqual({
      entries: [
        entry({ name: "Alice", plays: 1, wins: 1 }),
        entry({ name: "Bob", plays: 1, losses: 1 }),
      ],
      slots: { X: "Alice", O: "Bob" },
    });
    expect(JSON.parse(storage.values.get(LEDGER_STORAGE_KEY) ?? "")).toMatchObject({
      schemaVersion: 1,
      slots: { X: "Alice", O: "Bob" },
    });
  });

  it("replaces corrupt stored data with a clean ledger on the next save", () => {
    const storage = new MemoryStorage();
    storage.seed(LEDGER_STORAGE_KEY, "{");
    const store = createLedgerStore(storage);

    const saved = store.saveSlots({ X: "Sam", O: "Ada" });

    expect(saved.ok).toBe(true);
    expect(store.load()).toEqual({
      status: "ok",
      ledger: { entries: [], slots: { X: "Sam", O: "Ada" } },
    });
  });

  it("returns a typed failure when local storage rejects the write", () => {
    const storage = new MemoryStorage();
    storage.failWrites = true;

    expect(createLedgerStore(storage).saveSlots({ X: "Sam", O: "Ada" })).toEqual({
      ok: false,
      reason: STORAGE_WRITE_FAILED_REASON,
    });
  });
});

describe("deleteAlias", () => {
  it("removes one case-insensitive match and keeps the other rows and slots", () => {
    const storage = new MemoryStorage();
    const store = createLedgerStore(storage);
    store.recordMatch(makeResult({ aliasX: "Alice", aliasO: "Bob" }));
    store.saveSlots({ X: "Alice", O: "Bob" });

    const deleted = store.deleteAlias("  alice ");

    expect(deleted.ok).toBe(true);
    expect(store.load().ledger).toEqual({
      entries: [entry({ name: "Bob", plays: 1, losses: 1 })],
      slots: { X: "Alice", O: "Bob" },
    });
  });

  it("leaves storage untouched for an unknown alias", () => {
    const storage = new MemoryStorage();
    const store = createLedgerStore(storage);
    store.recordMatch(makeResult());
    const before = storage.values.get(LEDGER_STORAGE_KEY);
    const writesBefore = storage.writes;

    const deleted = store.deleteAlias("Nobody");

    expect(deleted.ok).toBe(true);
    expect(storage.values.get(LEDGER_STORAGE_KEY)).toBe(before);
    expect(storage.writes).toBe(writesBefore);
  });

  it("reports unavailable storage and write failures without throwing", () => {
    expect(createLedgerStore(null).deleteAlias("Alice")).toEqual({
      ok: false,
      reason: STORAGE_UNAVAILABLE_REASON,
    });

    const storage = new MemoryStorage();
    const store = createLedgerStore(storage);
    store.recordMatch(makeResult());
    storage.failWrites = true;

    expect(store.deleteAlias("Alice")).toEqual({
      ok: false,
      reason: STORAGE_WRITE_FAILED_REASON,
    });
  });
});

describe("resetLedger", () => {
  it("clears every aggregate and both alias slots but not the settings key", () => {
    const storage = new MemoryStorage();
    const settings = JSON.stringify({ muted: true });
    storage.seed(SETTINGS_STORAGE_KEY, settings);
    const store = createLedgerStore(storage);
    store.recordMatch(makeResult());
    store.saveSlots({ X: "Alice", O: "Bob" });

    const reset = store.resetLedger();

    expect(reset.ok).toBe(true);
    expect(store.load().ledger).toEqual({
      entries: [],
      slots: { X: "", O: "" },
    });
    expect(storage.getItem(SETTINGS_STORAGE_KEY)).toBe(settings);
  });

  it("reports unavailable storage instead of throwing", () => {
    expect(createLedgerStore(null).resetLedger()).toEqual({
      ok: false,
      reason: STORAGE_UNAVAILABLE_REASON,
    });
  });
});

describe("replaceEntries", () => {
  it("replaces every aggregate in one write and keeps both alias slots", () => {
    const storage = new MemoryStorage();
    const store = createLedgerStore(storage);
    store.recordMatch(makeResult());
    store.saveSlots({ X: "Alice", O: "Bob" });
    const writesBefore = storage.writes;

    const replaced = store.replaceEntries([
      entry({ name: "Zoe", plays: 2, wins: 2 }),
      entry({ name: "Yuri", plays: 2, draws: 2 }),
    ]);

    expect(replaced.ok).toBe(true);
    expect(storage.writes).toBe(writesBefore + 1);
    expect(store.load().ledger).toEqual({
      entries: [
        entry({ name: "Zoe", plays: 2, wins: 2 }),
        entry({ name: "Yuri", plays: 2, draws: 2 }),
      ],
      slots: { X: "Alice", O: "Bob" },
    });
  });

  it("rejects invalid replacement records without touching stored data", () => {
    const storage = new MemoryStorage();
    const store = createLedgerStore(storage);
    store.recordMatch(makeResult());
    const before = storage.values.get(LEDGER_STORAGE_KEY);
    const writesBefore = storage.writes;

    const replaced = store.replaceEntries([
      entry({ name: "Zoe", plays: 2, wins: 1 }),
    ]);

    expect(replaced.ok).toBe(false);
    expect(storage.values.get(LEDGER_STORAGE_KEY)).toBe(before);
    expect(storage.writes).toBe(writesBefore);
  });

  it("reports unavailable storage and write failures without throwing", () => {
    expect(createLedgerStore(null).replaceEntries([])).toEqual({
      ok: false,
      reason: STORAGE_UNAVAILABLE_REASON,
    });

    const storage = new MemoryStorage();
    const store = createLedgerStore(storage);
    storage.failWrites = true;

    expect(store.replaceEntries([])).toEqual({
      ok: false,
      reason: STORAGE_WRITE_FAILED_REASON,
    });
  });
});
