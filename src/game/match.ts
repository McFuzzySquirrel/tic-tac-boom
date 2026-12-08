/**
 * Pure match state machine for Tic Tac Boom.
 *
 * The engine sequences turns over the immutable board and bomb rules:
 * roll, bomb resolution, placement, win/draw check. It owns no timer, DOM,
 * React, promise or storage concern; randomness arrives through the injected
 * {@link Rng} carried by the match state.
 *
 * A fresh match starts in `awaiting-placement` with X active, so the first
 * placement is bomb-free. Once that placement lands, every later turn begins
 * in `awaiting-roll` and must call {@link rollForTurn} exactly once before a
 * placement is accepted. A detonation moves the turn to `awaiting-bomb`, where
 * placement is refused until {@link resolvePendingBomb} commits the effect
 * fixed at roll time.
 */

import { type BombEvent, resolveBomb, rollBomb } from "./bomb";
import {
  type Board,
  type Mark,
  createBoard,
  getWinner,
  isDraw,
  placeMark as placeOnBoard,
} from "./board";
import type { Rng } from "./rng";

/** A finished match is won by a mark, or drawn. */
export type MatchOutcome = Mark | "draw";

/**
 * - `awaiting-placement`: the active player may place; the first placement of
 *   a match starts here without a roll.
 * - `awaiting-roll`: the turn has just changed and exactly one bomb roll is due.
 * - `awaiting-bomb`: a detonation is fixed and must be committed before placing.
 * - `finished`: a win or draw ended the match; every action is refused.
 * - `abandoned`: the match was quit and produced no result.
 */
export type MatchPhase =
  | "awaiting-placement"
  | "awaiting-roll"
  | "awaiting-bomb"
  | "finished"
  | "abandoned";

/** Per-player bomb counters, matching the PRD glossary. */
export interface PlayerBombStats {
  /** This player's own marks removed by bombs. */
  blownUp: number;
  /** Detonations that did not remove one of this player's marks. */
  survived: number;
}

/** The bomb aggregate carried by a finished match. */
export type MatchBombStats = Readonly<Record<Mark, PlayerBombStats>>;

/** Everything the ledger and end screen need to know about a finished match. */
export interface MatchResult {
  aliasX: string;
  aliasO: string;
  outcome: MatchOutcome;
  detonations: BombEvent[];
  bombStats: { X: PlayerBombStats; O: PlayerBombStats };
}

/** The complete immutable state of one match. */
export interface MatchState {
  readonly aliasX: string;
  readonly aliasO: string;
  readonly board: Board;
  readonly activeMark: Mark;
  readonly phase: MatchPhase;
  /** Fixed at roll time and cleared only by a successful commit. */
  readonly pendingBomb: BombEvent | null;
  /** Every committed detonation, in order; pending bombs are not included. */
  readonly detonations: readonly BombEvent[];
  readonly bombStats: MatchBombStats;
  /** Set only when the match reaches `finished`. */
  readonly outcome: MatchOutcome | null;
  /** Number of marks placed so far; zero until the first placement. */
  readonly placements: number;
  readonly rng: Rng;
}

/** Inputs required to begin a match. */
export interface CreateMatchOptions {
  aliasX: string;
  aliasO: string;
  /** Injected so tests and seeded journeys never depend on Math.random. */
  rng: Rng;
}

function emptyBombStats(): Record<Mark, PlayerBombStats> {
  return {
    X: { blownUp: 0, survived: 0 },
    O: { blownUp: 0, survived: 0 },
  };
}

function otherMark(mark: Mark): Mark {
  return mark === "X" ? "O" : "X";
}

function assertPlaying(state: MatchState, action: string): void {
  if (state.phase === "finished") {
    throw new Error(`Cannot ${action} after the match has finished.`);
  }
  if (state.phase === "abandoned") {
    throw new Error(`Cannot ${action} after the match has been abandoned.`);
  }
}

/**
 * Start a fresh match. X always moves first and the first placement never rolls.
 */
export function createMatch(options: CreateMatchOptions): MatchState {
  return {
    aliasX: options.aliasX,
    aliasO: options.aliasO,
    board: createBoard(),
    activeMark: "X",
    phase: "awaiting-placement",
    pendingBomb: null,
    detonations: [],
    bombStats: emptyBombStats(),
    outcome: null,
    placements: 0,
    rng: options.rng,
  };
}

/**
 * Roll exactly once at the start of a turn after the first placement.
 * A miss moves straight to placement; a detonation fixes its square and
 * outcome and waits in `awaiting-bomb` without touching the board.
 */
export function rollForTurn(state: MatchState): MatchState {
  assertPlaying(state, "roll for a bomb");
  if (state.phase !== "awaiting-roll") {
    throw new Error("A bomb may only be rolled once at the start of a turn.");
  }

  const event = rollBomb(state.board, state.rng);
  if (event === null) {
    return { ...state, phase: "awaiting-placement" };
  }

  return { ...state, phase: "awaiting-bomb", pendingBomb: event };
}

/**
 * Place the active mark. Placement is refused while a bomb is pending, before
 * the turn's roll, and after the match has finished or been abandoned.
 * A win or draw is evaluated immediately after the mark lands.
 */
export function placeMark(state: MatchState, square: number): MatchState {
  assertPlaying(state, "place a mark");
  if (state.phase === "awaiting-bomb") {
    throw new Error("A bomb is pending; resolve it before placing a mark.");
  }
  if (state.phase !== "awaiting-placement") {
    throw new Error("Roll for a bomb at the start of the turn before placing.");
  }

  const board = placeOnBoard(state.board, square, state.activeMark);
  const placements = state.placements + 1;
  const winner = getWinner(board);

  if (winner !== null) {
    return {
      ...state,
      board,
      placements,
      phase: "finished",
      outcome: winner,
      pendingBomb: null,
    };
  }

  if (isDraw(board)) {
    return {
      ...state,
      board,
      placements,
      phase: "finished",
      outcome: "draw",
      pendingBomb: null,
    };
  }

  return {
    ...state,
    board,
    placements,
    activeMark: otherMark(state.activeMark),
    phase: "awaiting-roll",
    pendingBomb: null,
  };
}

/** Add one committed detonation to the glossary counters. */
function countDetonation(stats: MatchBombStats, event: BombEvent): MatchBombStats {
  if (event.outcome === "fizzle") {
    return {
      X: { ...stats.X, survived: stats.X.survived + 1 },
      O: { ...stats.O, survived: stats.O.survived + 1 },
    };
  }

  // A hit records the mark it removed, so its owner is unambiguous.
  const owner = event.mark;
  if (owner === undefined) {
    throw new Error("A hit bomb event must carry the removed mark.");
  }
  const survivor = otherMark(owner);

  return {
    X: {
      blownUp: stats.X.blownUp + (owner === "X" ? 1 : 0),
      survived: stats.X.survived + (survivor === "X" ? 1 : 0),
    },
    O: {
      blownUp: stats.O.blownUp + (owner === "O" ? 1 : 0),
      survived: stats.O.survived + (survivor === "O" ? 1 : 0),
    },
  };
}

/**
 * Commit the pending detonation: apply the removal or fizzle exactly once,
 * record the event and update the bomb counters. The turn stays with the same
 * player and becomes ready for placement. Win and draw are not re-evaluated
 * here because a bomb can only remove marks, never complete a line.
 */
export function resolvePendingBomb(state: MatchState): MatchState {
  assertPlaying(state, "resolve a bomb");
  if (state.phase !== "awaiting-bomb" || state.pendingBomb === null) {
    throw new Error("No bomb is pending for this turn.");
  }

  const event = state.pendingBomb;
  const board = resolveBomb(state.board, event);

  return {
    ...state,
    board,
    phase: "awaiting-placement",
    pendingBomb: null,
    detonations: [...state.detonations, event],
    bombStats: countDetonation(state.bombStats, event),
  };
}

/**
 * Abandon a live match. Quitting discards the outcome: an abandoned match has
 * no {@link MatchResult} and is never recorded. A finished match cannot be
 * converted back into an abandoned one.
 */
export function quitMatch(state: MatchState): MatchState {
  assertPlaying(state, "quit the match");

  return {
    ...state,
    phase: "abandoned",
    pendingBomb: null,
    outcome: null,
  };
}

/**
 * The result of a finished match, or null while it is still live, abandoned or
 * quit. Every call returns fresh arrays and counter objects so callers cannot
 * mutate engine state.
 */
export function getMatchResult(state: MatchState): MatchResult | null {
  if (state.phase !== "finished" || state.outcome === null) {
    return null;
  }

  return {
    aliasX: state.aliasX,
    aliasO: state.aliasO,
    outcome: state.outcome,
    detonations: state.detonations.map((event) => ({ ...event })),
    bombStats: {
      X: { ...state.bombStats.X },
      O: { ...state.bombStats.O },
    },
  };
}

/** True only after a win or draw ended the match. */
export function isMatchFinished(state: MatchState): boolean {
  return state.phase === "finished";
}
