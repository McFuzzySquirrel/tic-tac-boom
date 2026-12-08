/**
 * Pure bomb rules for Tic Tac Boom.
 *
 * A roll samples the single shared chance constant, then (on detonation) picks
 * one of the nine squares uniformly and records the outcome against the board
 * as it stood at roll time. Applying the removal is a separate commit step so
 * the match machine can telegraph the pending bomb first.
 */

import { type Board, type Mark, isValidSquare, removeMark } from "./board";
import type { Rng } from "./rng";

/** The one place the bomb probability is defined. */
export const BOMB_CHANCE = 0.25;

/** Squares are always chosen from the full board, including empty ones. */
export const DETONATION_SQUARE_COUNT = 9;

export interface BombEvent {
  /** 0-8, row-major. */
  square: number;
  outcome: "hit" | "fizzle";
  /** Present only when outcome is "hit". */
  mark?: Mark;
}

export interface BombResolution {
  board: Board;
  event: BombEvent;
}

/** A detonation occurs only for a sample strictly below BOMB_CHANCE. */
export function shouldDetonate(rng: Rng): boolean {
  return rng() < BOMB_CHANCE;
}

/**
 * Pick one of the nine squares uniformly.
 * Samples are clamped so a broken source (negative, NaN, Infinity or exactly 1)
 * can never produce an address outside 0-8.
 */
export function selectDetonationSquare(rng: Rng): number {
  const sample = rng();
  if (!Number.isFinite(sample)) {
    return 0;
  }

  const square = Math.floor(sample * DETONATION_SQUARE_COUNT);
  if (square < 0) {
    return 0;
  }
  if (square >= DETONATION_SQUARE_COUNT) {
    return DETONATION_SQUARE_COUNT - 1;
  }
  return square;
}

/** Fix the outcome for a detonation on `square` against the current board. */
export function bombEventAt(board: Board, square: number): BombEvent {
  if (!isValidSquare(square)) {
    throw new RangeError(`Bomb square must be an integer from 0 to 8; received ${String(square)}.`);
  }

  const mark = board[square] ?? null;
  return mark === null
    ? { square, outcome: "fizzle" }
    : { square, outcome: "hit", mark };
}

/**
 * Roll the bomb for a turn.
 * Consumes one sample for the chance and, only on detonation, one more for the
 * target. Returns null when no bomb is triggered.
 */
export function rollBomb(board: Board, rng: Rng): BombEvent | null {
  if (!shouldDetonate(rng)) {
    return null;
  }

  return bombEventAt(board, selectDetonationSquare(rng));
}

/**
 * Commit a previously rolled bomb event to the board.
 * A hit removes exactly the mark recorded at roll time; a fizzle changes
 * nothing. The caller's board is never mutated.
 */
export function resolveBomb(board: Board, event: BombEvent): Board {
  if (!isValidSquare(event.square)) {
    throw new RangeError(`Bomb square must be an integer from 0 to 8; received ${String(event.square)}.`);
  }

  if (event.outcome === "fizzle") {
    return board.slice();
  }

  if (event.mark === undefined) {
    throw new Error("A hit bomb event must carry the removed mark.");
  }

  if ((board[event.square] ?? null) !== event.mark) {
    throw new Error(`Square ${event.square} no longer holds the rolled mark ${event.mark}.`);
  }

  return removeMark(board, event.square);
}

/** Resolve an immediate detonation on a known square (roll and commit in one call). */
export function detonate(board: Board, square: number): BombResolution {
  const event = bombEventAt(board, square);
  return { board: resolveBomb(board, event), event };
}
