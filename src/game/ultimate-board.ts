import {
  type Board,
  type Mark,
  WINNING_LINES,
  createBoard,
  getWinner,
  isFull,
  isValidSquare,
  placeMark,
} from "./board";

export const ULTIMATE_BOARD_COUNT = 9;

export type MiniBoardResult = Mark | "draw" | null;
export type UltimateOutcome = Mark | "draw";

export interface UltimateBoardState {
  readonly miniBoards: readonly Board[];
  readonly miniBoardResults: readonly MiniBoardResult[];
  /** The active mini-board, or null when the next player chooses one. */
  readonly targetMiniBoard: number | null;
  readonly outcome: UltimateOutcome | null;
}

/** Create nine independent empty mini-boards. */
export function createUltimateBoard(): UltimateBoardState {
  return {
    miniBoards: Array.from({ length: ULTIMATE_BOARD_COUNT }, () => createBoard()),
    miniBoardResults: Array.from({ length: ULTIMATE_BOARD_COUNT }, () => null),
    targetMiniBoard: null,
    outcome: null,
  };
}

/** The result of one mini-board, or null while it is still open. */
export function getMiniBoardResult(board: Board): MiniBoardResult {
  const winner = getWinner(board);
  if (winner !== null) {
    return winner;
  }
  return isFull(board) ? "draw" : null;
}

/** The macro-board winner, if any. Drawn mini-boards never count for a mark. */
export function getUltimateOutcome(
  results: readonly MiniBoardResult[],
): UltimateOutcome | null {
  for (const [a, b, c] of WINNING_LINES) {
    const first = results[a] ?? null;
    if (first !== null && first !== "draw" && first === results[b] && first === results[c]) {
      return first;
    }
  }

  return results.length === ULTIMATE_BOARD_COUNT && results.every((result) => result !== null)
    ? "draw"
    : null;
}

/** Open mini-boards the active player may select or play in. */
export function getPlayableMiniBoards(state: UltimateBoardState): number[] {
  if (state.outcome !== null) {
    return [];
  }

  const target = state.targetMiniBoard;
  if (target !== null && state.miniBoardResults[target] === null) {
    return [target];
  }

  return state.miniBoardResults.flatMap((result, index) => (result === null ? [index] : []));
}

/** True when both the mini-board and local cell are legal for the next move. */
export function canPlayUltimateMove(
  state: UltimateBoardState,
  miniBoard: number,
  square: number,
): boolean {
  if (!isValidSquare(miniBoard) || !isValidSquare(square) || state.outcome !== null) {
    return false;
  }
  if (state.miniBoardResults[miniBoard] !== null) {
    return false;
  }
  if (state.miniBoards[miniBoard]?.[square] !== null) {
    return false;
  }

  const target = state.targetMiniBoard;
  return (
    target === null ||
    state.miniBoardResults[target] !== null ||
    miniBoard === target
  );
}

/** Place a mark and keep the mini-board active until it closes. */
export function playUltimateMove(
  state: UltimateBoardState,
  miniBoard: number,
  square: number,
  mark: Mark,
): UltimateBoardState {
  if (!isValidSquare(miniBoard)) {
    throw new RangeError(`Mini-board must be an integer from 0 to 8; received ${String(miniBoard)}.`);
  }
  if (!canPlayUltimateMove(state, miniBoard, square)) {
    throw new Error("That mini-board or square is not available for the next move.");
  }

  const miniBoards = state.miniBoards.slice();
  const currentBoard = state.miniBoards[miniBoard];
  if (currentBoard === undefined) {
    throw new Error(`Mini-board ${miniBoard} is missing.`);
  }
  const nextBoard = placeMark(currentBoard, square, mark);
  miniBoards[miniBoard] = nextBoard;

  const miniBoardResults = state.miniBoardResults.slice();
  miniBoardResults[miniBoard] = getMiniBoardResult(nextBoard);
  const outcome = getUltimateOutcome(miniBoardResults);

  return {
    miniBoards,
    miniBoardResults,
    targetMiniBoard: outcome === null && miniBoardResults[miniBoard] === null ? miniBoard : null,
    outcome,
  };
}
