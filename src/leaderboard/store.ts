/**
 * Ledger persistence over injectable local storage.
 *
 * The store owns the `tictacboom.ledger.v1` record: alias aggregates plus the
 * remembered alias slots. It never stores per-match history, never touches the
 * settings key and never performs I/O other than reads and writes through the
 * injected {@link LedgerStorage}. Every operation returns a typed result so a
 * corrupt record or a failing browser store becomes a notice for the player,
 * never an exception that blocks a match.
 */

import type { MatchResult } from "../game/match";

/** The only key that holds leaderboard aggregates and alias slots. */
export const LEDGER_STORAGE_KEY = "tictacboom.ledger.v1";

/**
 * The mute setting lives in this key. Exposed so no other module invents a
 * spelling; the ledger never reads or writes it.
 */
export const SETTINGS_STORAGE_KEY = "tictacboom.settings.v1";

/** The two remembered alias slots, one per mark. */
export interface AliasSlots {
  X: string;
  O: string;
}

/** One alias aggregate exactly as the leaderboard file contract defines it. */
export interface LedgerEntry {
  /** Display spelling of the alias, kept from the first time it was stored. */
  name: string;
  plays: number;
  wins: number;
  draws: number;
  losses: number;
  blownUp: number;
  bombsSurvived: number;
}

/** The in-memory shape of a stored ledger. */
export interface Ledger {
  readonly entries: readonly LedgerEntry[];
  readonly slots: AliasSlots;
}

/** The minimal storage surface the store needs; `window.localStorage` fits. */
export interface LedgerStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Loading either starts clean (`ok`) or resets unreadable data (`reset`). */
export type LedgerLoadResult =
  | { status: "ok"; ledger: Ledger }
  | { status: "reset"; ledger: Ledger; reason: string };

/** A write either lands in one `setItem` or reports why it did not. */
export type StoreWriteResult<T> =
  | { ok: true; value: T }
  | { ok: false; reason: string };

/** The persistence API consumed by the App and later leaderboard screens. */
export interface LedgerStore {
  /** Read and validate the stored ledger. Never throws. */
  load(): LedgerLoadResult;
  /** Apply a finished match's aggregates and persist the result atomically. */
  recordMatch(result: MatchResult): StoreWriteResult<Ledger>;
  /** Remember the last aliases used in each slot, keeping the aggregates. */
  saveSlots(slots: AliasSlots): StoreWriteResult<Ledger>;
  /**
   * Remove one alias aggregate, matching the name after trimming and case
   * folding. Alias slots and every other entry are preserved.
   */
  deleteAlias(name: string): StoreWriteResult<Ledger>;
  /**
   * Remove every aggregate and both remembered alias slots in one write.
   * The mute setting lives under another key and is never touched.
   */
  resetLedger(): StoreWriteResult<Ledger>;
  /**
   * Replace every aggregate with already-validated import entries in exactly
   * one write, preserving both remembered alias slots. Either all entries are
   * stored or none are; the previous board is never partially overwritten.
   */
  replaceEntries(entries: readonly LedgerEntry[]): StoreWriteResult<Ledger>;
}

export const STORAGE_UNAVAILABLE_REASON =
  "Records are not being saved because local storage is unavailable.";

export const STORAGE_WRITE_FAILED_REASON =
  "Records are not being saved because local storage rejected the write.";

const CORRUPT_REASON =
  "Stored leaderboard data could not be read; starting with an empty leaderboard.";
const VERSION_REASON =
  "Stored leaderboard data uses an unsupported version; starting with an empty leaderboard.";
const ALIASES_REASON =
  "Stored leaderboard data has no alias list; starting with an empty leaderboard.";
const ENTRY_REASON =
  "Stored leaderboard data contains an invalid alias record; starting with an empty leaderboard.";
const REPLACE_REASON = "The imported leaderboard records are invalid.";

const ALIAS_MAX_LENGTH = 16;
const ALIAS_PATTERN = /^[\p{L}\p{N} _-]+$/u;

type ParseResult =
  | { ok: true; ledger: Ledger }
  | { ok: false; reason: string };

type ReadResult =
  | { ok: true; ledger: Ledger }
  | { ok: false; reason: string };

function emptyLedger(): Ledger {
  return { entries: [], slots: { X: "", O: "" } };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isValidStoredName(name: string): boolean {
  const trimmed = name.trim();
  const length = Array.from(trimmed).length;
  return length >= 1 && length <= ALIAS_MAX_LENGTH && ALIAS_PATTERN.test(trimmed);
}

function parseEntry(candidate: unknown): LedgerEntry | null {
  if (!isRecord(candidate)) {
    return null;
  }

  const { name, plays, wins, draws, losses, blownUp, bombsSurvived } = candidate;
  if (typeof name !== "string" || !isValidStoredName(name)) {
    return null;
  }
  if (
    !isCount(plays) ||
    !isCount(wins) ||
    !isCount(draws) ||
    !isCount(losses) ||
    !isCount(blownUp) ||
    !isCount(bombsSurvived)
  ) {
    return null;
  }
  if (wins + draws + losses !== plays) {
    return null;
  }

  return { name, plays, wins, draws, losses, blownUp, bombsSurvived };
}

function parseSlots(value: unknown): AliasSlots {
  if (!isRecord(value)) {
    return { X: "", O: "" };
  }
  return {
    X: typeof value.X === "string" ? value.X : "",
    O: typeof value.O === "string" ? value.O : "",
  };
}

/** Names compare after trimming and case folding; spelling is kept as stored. */
function nameKey(name: string): string {
  return name.trim().toLowerCase();
}

function parseStoredLedger(raw: string): ParseResult {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return { ok: false, reason: CORRUPT_REASON };
  }

  if (!isRecord(value)) {
    return { ok: false, reason: CORRUPT_REASON };
  }
  if (value.schemaVersion !== 1) {
    return { ok: false, reason: VERSION_REASON };
  }
  if (!Array.isArray(value.aliases)) {
    return { ok: false, reason: ALIASES_REASON };
  }

  const entries: LedgerEntry[] = [];
  const seen = new Set<string>();
  for (const candidate of value.aliases) {
    const entry = parseEntry(candidate);
    if (entry === null) {
      return { ok: false, reason: ENTRY_REASON };
    }
    const key = nameKey(entry.name);
    if (seen.has(key)) {
      return { ok: false, reason: ENTRY_REASON };
    }
    seen.add(key);
    entries.push(entry);
  }

  return {
    ok: true,
    ledger: { entries, slots: parseSlots(value.slots) },
  };
}

function serializeLedger(ledger: Ledger): string {
  return JSON.stringify({
    schemaVersion: 1,
    aliases: ledger.entries,
    slots: { X: ledger.slots.X, O: ledger.slots.O },
  });
}

interface MatchTotals {
  plays: number;
  wins: number;
  draws: number;
  losses: number;
  blownUp: number;
  bombsSurvived: number;
}

function zeroTotals(): MatchTotals {
  return { plays: 0, wins: 0, draws: 0, losses: 0, blownUp: 0, bombsSurvived: 0 };
}

/**
 * Pure aggregation for one finished match per LB-FR-07. The result's outcome
 * and bomb stats are taken as handed over by the engine; nothing is
 * recalculated here. Existing entries keep their stored display spelling and
 * an unseen alias is added with the spelling it was played under.
 */
export function applyMatchResult(
  entries: readonly LedgerEntry[],
  result: MatchResult,
): LedgerEntry[] {
  const deltas = new Map<string, { name: string; totals: MatchTotals }>();

  function totalsFor(alias: string): MatchTotals {
    const key = nameKey(alias);
    let bucket = deltas.get(key);
    if (bucket === undefined) {
      bucket = { name: alias, totals: zeroTotals() };
      deltas.set(key, bucket);
    }
    return bucket.totals;
  }

  const x = totalsFor(result.aliasX);
  const o = totalsFor(result.aliasO);

  x.plays += 1;
  o.plays += 1;

  if (result.outcome === "X") {
    x.wins += 1;
    o.losses += 1;
  } else if (result.outcome === "O") {
    o.wins += 1;
    x.losses += 1;
  } else {
    x.draws += 1;
    o.draws += 1;
  }

  x.blownUp += result.bombStats.X.blownUp;
  x.bombsSurvived += result.bombStats.X.survived;
  o.blownUp += result.bombStats.O.blownUp;
  o.bombsSurvived += result.bombStats.O.survived;

  const next = entries.map((entry) => ({ ...entry }));
  for (const [key, { name, totals }] of deltas) {
    const index = next.findIndex((entry) => nameKey(entry.name) === key);
    if (index === -1) {
      next.push({ name: name.trim(), ...totals });
      continue;
    }
    const existing = next[index];
    if (existing === undefined) {
      continue;
    }
    next[index] = {
      ...existing,
      plays: existing.plays + totals.plays,
      wins: existing.wins + totals.wins,
      draws: existing.draws + totals.draws,
      losses: existing.losses + totals.losses,
      blownUp: existing.blownUp + totals.blownUp,
      bombsSurvived: existing.bombsSurvived + totals.bombsSurvived,
    };
  }

  return next;
}

/**
 * Defensively re-check entries handed to a replacement write. The file codec
 * has already validated them, but the store never persists records that break
 * its own invariants. Entries are copied so callers cannot mutate storage.
 */
function readReplacementEntries(
  entries: readonly LedgerEntry[],
): LedgerEntry[] | null {
  const next: LedgerEntry[] = [];
  const seen = new Set<string>();
  for (const candidate of entries) {
    const parsed = parseEntry(candidate);
    if (parsed === null) {
      return null;
    }
    const key = nameKey(parsed.name);
    if (seen.has(key)) {
      return null;
    }
    seen.add(key);
    next.push(parsed);
  }
  return next;
}

function defaultStorage(): LedgerStorage | null {
  try {
    if (typeof window === "undefined") {
      return null;
    }
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

/**
 * Read the stored ledger for a write. Corrupt data is replaced rather than
 * repaired; a storage read failure aborts the write so unknown data is not
 * silently clobbered.
 */
function readForWrite(storage: LedgerStorage): ReadResult {
  let raw: string | null;
  try {
    raw = storage.getItem(LEDGER_STORAGE_KEY);
  } catch {
    return { ok: false, reason: STORAGE_UNAVAILABLE_REASON };
  }

  if (raw === null) {
    return { ok: true, ledger: emptyLedger() };
  }

  const parsed = parseStoredLedger(raw);
  if (!parsed.ok) {
    return { ok: true, ledger: emptyLedger() };
  }
  return { ok: true, ledger: parsed.ledger };
}

function writeLedger(storage: LedgerStorage, ledger: Ledger): StoreWriteResult<Ledger> {
  const serialized = serializeLedger(ledger);
  try {
    storage.setItem(LEDGER_STORAGE_KEY, serialized);
  } catch {
    return { ok: false, reason: STORAGE_WRITE_FAILED_REASON };
  }
  return { ok: true, value: ledger };
}

/**
 * Create a ledger store over `storage`. Pass `null` (or omit in an
 * environment without local storage) to get a store whose operations report
 * that records cannot be saved instead of throwing.
 */
export function createLedgerStore(storage: LedgerStorage | null = defaultStorage()): LedgerStore {
  return {
    load(): LedgerLoadResult {
      if (storage === null) {
        return { status: "reset", ledger: emptyLedger(), reason: STORAGE_UNAVAILABLE_REASON };
      }

      let raw: string | null;
      try {
        raw = storage.getItem(LEDGER_STORAGE_KEY);
      } catch {
        return { status: "reset", ledger: emptyLedger(), reason: STORAGE_UNAVAILABLE_REASON };
      }

      if (raw === null) {
        return { status: "ok", ledger: emptyLedger() };
      }

      const parsed = parseStoredLedger(raw);
      if (!parsed.ok) {
        return { status: "reset", ledger: emptyLedger(), reason: parsed.reason };
      }
      return { status: "ok", ledger: parsed.ledger };
    },

    recordMatch(result: MatchResult): StoreWriteResult<Ledger> {
      if (storage === null) {
        return { ok: false, reason: STORAGE_UNAVAILABLE_REASON };
      }

      const current = readForWrite(storage);
      if (!current.ok) {
        return { ok: false, reason: current.reason };
      }

      const ledger: Ledger = {
        entries: applyMatchResult(current.ledger.entries, result),
        slots: { X: result.aliasX, O: result.aliasO },
      };
      return writeLedger(storage, ledger);
    },

    saveSlots(slots: AliasSlots): StoreWriteResult<Ledger> {
      if (storage === null) {
        return { ok: false, reason: STORAGE_UNAVAILABLE_REASON };
      }

      const current = readForWrite(storage);
      if (!current.ok) {
        return { ok: false, reason: current.reason };
      }

      const ledger: Ledger = {
        entries: current.ledger.entries,
        slots: { X: slots.X, O: slots.O },
      };
      return writeLedger(storage, ledger);
    },

    deleteAlias(name: string): StoreWriteResult<Ledger> {
      if (storage === null) {
        return { ok: false, reason: STORAGE_UNAVAILABLE_REASON };
      }

      const current = readForWrite(storage);
      if (!current.ok) {
        return { ok: false, reason: current.reason };
      }

      const key = nameKey(name);
      const entries = current.ledger.entries.filter((entry) => nameKey(entry.name) !== key);
      if (entries.length === current.ledger.entries.length) {
        return { ok: true, value: current.ledger };
      }

      const ledger: Ledger = { entries, slots: current.ledger.slots };
      return writeLedger(storage, ledger);
    },

    resetLedger(): StoreWriteResult<Ledger> {
      if (storage === null) {
        return { ok: false, reason: STORAGE_UNAVAILABLE_REASON };
      }

      const current = readForWrite(storage);
      if (!current.ok) {
        return { ok: false, reason: current.reason };
      }

      return writeLedger(storage, emptyLedger());
    },

    replaceEntries(entries: readonly LedgerEntry[]): StoreWriteResult<Ledger> {
      if (storage === null) {
        return { ok: false, reason: STORAGE_UNAVAILABLE_REASON };
      }

      const current = readForWrite(storage);
      if (!current.ok) {
        return { ok: false, reason: current.reason };
      }

      const next = readReplacementEntries(entries);
      if (next === null) {
        return { ok: false, reason: REPLACE_REASON };
      }

      return writeLedger(storage, {
        entries: next,
        slots: current.ledger.slots,
      });
    },
  };
}
