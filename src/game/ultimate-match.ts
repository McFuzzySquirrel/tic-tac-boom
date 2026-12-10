import { type BombEvent, resolveBomb, rollBomb } from "./bomb";
import {
  type MatchBombStats,
  type MatchResult,
  type PlayerBombStats,
} from "./match";
import {
  type Mark,
  isValidSquare,
} from "./board";
import {
  type UltimateBoardState,
  createUltimateBoard,
  getPlayableMiniBoards,
  playUltimateMove,
} from "./ultimate-board";
import type { Rng } from "./rng";

export type UltimateMatchPhase =
  | "awaiting-board-choice"
  | "awaiting-roll"
  | "awaiting-bomb"
  | "awaiting-placement"
  | "finished"
  | "abandoned";

export interface UltimatePendingBomb {
  readonly miniBoard: number;
  readonly event: BombEvent;
}

export interface UltimateMatchState {
  readonly aliasX: string;
  readonly aliasO: string;
  readonly board: UltimateBoardState;
  readonly activeMark: Mark;
  readonly phase: UltimateMatchPhase;
  readonly selectedMiniBoard: number | null;
  readonly pendingBomb: UltimatePendingBomb | null;
  readonly detonations: readonly BombEvent[];
  readonly bombStats: MatchBombStats;
  readonly outcome: Mark | "draw" | null;
  readonly placements: number;
  readonly rng: Rng;
}

export interface CreateUltimateMatchOptions {
  aliasX: string;
  aliasO: string;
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

function assertPlaying(state: UltimateMatchState, action: string): void {
  if (state.phase === "finished") {
    throw new Error(`Cannot ${action} after the match has finished.`);
  }
  if (state.phase === "abandoned") {
    throw new Error(`Cannot ${action} after the match has been abandoned.`);
  }
}

function countDetonation(stats: MatchBombStats, event: BombEvent): MatchBombStats {
  if (event.outcome === "fizzle") {
    return {
      X: { ...stats.X, survived: stats.X.survived + 1 },
      O: { ...stats.O, survived: stats.O.survived + 1 },
    };
  }

  if (event.mark === undefined) {
    throw new Error("A hit bomb event must carry the removed mark.");
  }
  const owner = event.mark;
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

export function createUltimateMatch(
  options: CreateUltimateMatchOptions,
): UltimateMatchState {
  return {
    aliasX: options.aliasX,
    aliasO: options.aliasO,
    board: createUltimateBoard(),
    activeMark: "X",
    phase: "awaiting-board-choice",
    selectedMiniBoard: null,
    pendingBomb: null,
    detonations: [],
    bombStats: emptyBombStats(),
    outcome: null,
    placements: 0,
    rng: options.rng,
  };
}

/** Select an open board; a later free choice triggers its turn's bomb roll. */
export function chooseUltimateMiniBoard(
  state: UltimateMatchState,
  miniBoard: number,
): UltimateMatchState {
  assertPlaying(state, "choose a mini-board");
  if (state.phase !== "awaiting-board-choice") {
    throw new Error("A mini-board may only be chosen when a free choice is required.");
  }
  if (!isValidSquare(miniBoard) || !getPlayableMiniBoards(state.board).includes(miniBoard)) {
    throw new Error("That mini-board is not available for the next move.");
  }

  const openingMove = state.placements === 0;
  return {
    ...state,
    selectedMiniBoard: miniBoard,
    phase: openingMove ? "awaiting-placement" : "awaiting-roll",
  };
}

/** Roll once on the selected open mini-board after the opening placement. */
export function rollForUltimateTurn(state: UltimateMatchState): UltimateMatchState {
  assertPlaying(state, "roll for a bomb");
  if (state.phase !== "awaiting-roll" || state.selectedMiniBoard === null) {
    throw new Error("A bomb may only be rolled after selecting the turn's mini-board.");
  }

  const board = state.board.miniBoards[state.selectedMiniBoard];
  if (board === undefined) {
    throw new Error(`Mini-board ${state.selectedMiniBoard} is missing.`);
  }
  const event = rollBomb(board, state.rng);
  if (event === null) {
    return { ...state, phase: "awaiting-placement" };
  }

  return {
    ...state,
    phase: "awaiting-bomb",
    pendingBomb: { miniBoard: state.selectedMiniBoard, event },
  };
}

/** Commit the fixed hit or fizzle on the selected mini-board exactly once. */
export function resolveUltimatePendingBomb(
  state: UltimateMatchState,
): UltimateMatchState {
  assertPlaying(state, "resolve a bomb");
  const pending = state.pendingBomb;
  if (state.phase !== "awaiting-bomb" || pending === null) {
    throw new Error("No bomb is pending for this turn.");
  }

  const currentBoard = state.board.miniBoards[pending.miniBoard];
  if (currentBoard === undefined) {
    throw new Error(`Mini-board ${pending.miniBoard} is missing.`);
  }
  const miniBoards = state.board.miniBoards.slice();
  miniBoards[pending.miniBoard] = resolveBomb(currentBoard, pending.event);

  return {
    ...state,
    board: { ...state.board, miniBoards },
    phase: "awaiting-placement",
    pendingBomb: null,
    detonations: [...state.detonations, { ...pending.event }],
    bombStats: countDetonation(state.bombStats, pending.event),
  };
}

/** Place in the selected mini-board, then continue it or request the next choice. */
export function placeUltimateMark(
  state: UltimateMatchState,
  square: number,
): UltimateMatchState {
  assertPlaying(state, "place a mark");
  if (state.phase === "awaiting-bomb") {
    throw new Error("A bomb is pending; resolve it before placing a mark.");
  }
  if (state.phase !== "awaiting-placement" || state.selectedMiniBoard === null) {
    throw new Error("Select an open mini-board and resolve its bomb before placing.");
  }
  if (!isValidSquare(square)) {
    throw new RangeError(`Square must be an integer from 0 to 8; received ${String(square)}.`);
  }

  const board = playUltimateMove(
    state.board,
    state.selectedMiniBoard,
    square,
    state.activeMark,
  );
  const placements = state.placements + 1;
  if (board.outcome !== null) {
    return {
      ...state,
      board,
      placements,
      phase: "finished",
      selectedMiniBoard: null,
      pendingBomb: null,
      outcome: board.outcome,
    };
  }

  const target = board.targetMiniBoard;
  const targetIsOpen =
    target !== null && board.miniBoardResults[target] === null;
  return {
    ...state,
    board,
    placements,
    activeMark: otherMark(state.activeMark),
    selectedMiniBoard: targetIsOpen ? target : null,
    phase: targetIsOpen ? "awaiting-roll" : "awaiting-board-choice",
    pendingBomb: null,
  };
}

export function quitUltimateMatch(state: UltimateMatchState): UltimateMatchState {
  assertPlaying(state, "quit the match");
  return {
    ...state,
    phase: "abandoned",
    selectedMiniBoard: null,
    pendingBomb: null,
    outcome: null,
  };
}

/** Adapt a finished Ultimate game to the existing Classic/ledger result shape. */
export function getUltimateMatchResult(state: UltimateMatchState): MatchResult | null {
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

export function isUltimateMatchFinished(state: UltimateMatchState): boolean {
  return state.phase === "finished";
}
