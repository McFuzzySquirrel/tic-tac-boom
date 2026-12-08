/**
 * Pure leaderboard ranking and derived-row helpers.
 *
 * This module knows nothing about React, local storage or file parsing: it
 * takes alias aggregates and returns new arrays, so callers can render or
 * preview them without any shared mutable state. The entry shape mirrors the
 * ledger contract structurally; importing the store's `LedgerEntry` would
 * couple ranking to persistence, which this task deliberately avoids.
 */

/**
 * The counter fields ranking and previews need. Every `LedgerEntry` from the
 * store satisfies this shape, so callers pass ledger entries directly.
 */
export interface LeaderboardEntry {
  /** Display spelling of the alias, as stored. */
  readonly name: string;
  readonly plays: number;
  readonly wins: number;
  readonly draws: number;
  readonly losses: number;
  readonly blownUp: number;
  readonly bombsSurvived: number;
}

/** An alias aggregate plus its 1-based rank and percentage win rate. */
export interface LeaderboardRow extends LeaderboardEntry {
  /** Contiguous position in the ranked order, starting at 1. */
  readonly rank: number;
  /** Win percentage from 0 to 100, rounded to one decimal place. */
  readonly winRate: number;
}

/** The counter pair a win rate depends on; lets callers pass plain totals. */
type WinRateInput = Pick<LeaderboardEntry, "wins" | "plays">;

/**
 * Wins divided by plays as a 0-100 percentage with one decimal place.
 * An alias with no plays reports 0 instead of dividing by zero.
 */
export function computeWinRate(entry: WinRateInput): number {
  if (entry.plays <= 0) {
    return 0;
  }
  return Math.round((entry.wins / entry.plays) * 1000) / 10;
}

/** Render a computed win percentage with exactly one decimal place. */
export function formatPercent(rate: number): string {
  const safe = Number.isFinite(rate) ? rate : 0;
  return `${safe.toFixed(1)}%`;
}

/**
 * The exact ratio used for ordering. Ranking compares the unrounded rate so
 * two entries that display the same percentage still order by their real
 * records, and a zero-play alias is treated as zero rather than NaN.
 */
function rateForSort(entry: LeaderboardEntry): number {
  return entry.plays > 0 ? entry.wins / entry.plays : 0;
}

/** Case-insensitive alias comparison used as the final ordering key. */
function compareAliases(left: string, right: string): number {
  const leftKey = left.trim().toLowerCase();
  const rightKey = right.trim().toLowerCase();
  if (leftKey < rightKey) {
    return -1;
  }
  if (leftKey > rightKey) {
    return 1;
  }
  return 0;
}

function compareEntries(left: LeaderboardEntry, right: LeaderboardEntry): number {
  if (left.wins !== right.wins) {
    return right.wins - left.wins;
  }

  const rateDifference = rateForSort(right) - rateForSort(left);
  if (rateDifference !== 0) {
    return rateDifference;
  }

  return compareAliases(left.name, right.name);
}

/**
 * Rank every alias by wins descending, then exact win rate descending, then
 * case-insensitive alias ascending. Returns new row objects with contiguous
 * ranks 1..n; the input array and its entries are never mutated.
 */
export function rankEntries(entries: readonly LeaderboardEntry[]): LeaderboardRow[] {
  return [...entries]
    .sort(compareEntries)
    .map((entry, index) => ({
      ...entry,
      rank: index + 1,
      winRate: computeWinRate(entry),
    }));
}

/** Sum `plays` across every entry, used by the import preview. */
export function totalPlays(entries: readonly Pick<LeaderboardEntry, "plays">[]): number {
  return entries.reduce((sum, entry) => sum + entry.plays, 0);
}
