import {
  type Board,
  type Mark,
  canPlace,
  getWinner,
  isFull,
  placeMark,
} from "./board";
import {
  canPlayUltimateMove,
  getPlayableMiniBoards,
  getUltimateOutcome,
  type UltimateBoardState,
} from "./ultimate-board";

const otherMark = (mark: Mark): Mark => (mark === "X" ? "O" : "X");

function createEvaluator(): (board: Board, activeMark: Mark, computerMark: Mark) => number {
  const cache = new Map<string, number>();

  function evaluate(board: Board, activeMark: Mark, computerMark: Mark): number {
    const key = `${activeMark}${computerMark}${board.map((cell) => cell ?? "-").join("")}`;
    const cached = cache.get(key);
    if (cached !== undefined) {
      return cached;
    }

    const winner = getWinner(board);
    if (winner !== null) {
      const score = winner === computerMark ? 1 : -1;
      cache.set(key, score);
      return score;
    }
    if (isFull(board)) {
      cache.set(key, 0);
      return 0;
    }

    const maximizing = activeMark === computerMark;
    let best = maximizing ? -Infinity : Infinity;
    for (let square = 0; square < board.length; square += 1) {
      if (!canPlace(board, square)) {
        continue;
      }
      const score = evaluate(
        placeMark(board, square, activeMark),
        otherMark(activeMark),
        computerMark,
      );
      best = maximizing ? Math.max(best, score) : Math.min(best, score);
    }
    cache.set(key, best);
    return best;
  }

  return evaluate;
}

function winningMove(board: Board, square: number, mark: Mark): boolean {
  return getWinner(placeMark(board, square, mark)) === mark;
}

function macroScore(
  state: UltimateBoardState,
  miniBoard: number,
  mark: Mark,
): number {
  const results = state.miniBoardResults.slice();
  results[miniBoard] = mark;
  if (getUltimateOutcome(results) === mark) {
    return 100;
  }

  const opponent = otherMark(mark);
  let score = 0;
  for (const [a, b, c] of [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8],
    [2, 4, 6],
  ] as const) {
    const line = [results[a], results[b], results[c]];
    if (line.filter((result) => result === mark).length === 2 && line.includes(null)) {
      score += 4;
    }
    if (line.filter((result) => result === opponent).length === 2 && line.includes(null)) {
      score += 6;
    }
  }
  return score;
}

/**
 * Pick a legal square with perfect-play 3x3 strategy. Tied moves use
 * row-major order, keeping decisions deterministic and separate from bomb RNG.
 */
export function chooseComputerMove(board: Board, mark: Mark): number {
  const evaluate = createEvaluator();
  let bestSquare = -1;
  let bestScore = -Infinity;
  for (let square = 0; square < board.length; square += 1) {
    if (!canPlace(board, square)) {
      continue;
    }
    const score = evaluate(placeMark(board, square, mark), otherMark(mark), mark);
    if (score > bestScore) {
      bestSquare = square;
      bestScore = score;
    }
  }
  if (bestSquare < 0) {
    throw new Error("The computer cannot move because the board has no open squares.");
  }
  return bestSquare;
}

/** Choose an available Ultimate mini-board with the best achievable local result. */
export function chooseComputerMiniBoard(state: UltimateBoardState, mark: Mark): number {
  const choices = getPlayableMiniBoards(state);
  const evaluate = createEvaluator();
  let bestMiniBoard = -1;
  let bestScore = -Infinity;

  for (const miniBoard of choices) {
    const board = state.miniBoards[miniBoard];
    if (board === undefined) {
      throw new Error(`Mini-board ${miniBoard} is missing.`);
    }
    const localScore = evaluate(board, mark, mark);
    const score =
      localScore * 20 +
      (localScore === 1 ? macroScore(state, miniBoard, mark) : 0);
    if (score > bestScore) {
      bestMiniBoard = miniBoard;
      bestScore = score;
    }
  }

  if (bestMiniBoard < 0) {
    throw new Error("The computer cannot choose a mini-board because none are available.");
  }
  return bestMiniBoard;
}

/** Choose a legal placement on the selected Ultimate mini-board. */
export function chooseComputerUltimateMove(
  state: UltimateBoardState,
  miniBoard: number,
  mark: Mark,
): number {
  const board = state.miniBoards[miniBoard];
  if (board === undefined || !getPlayableMiniBoards(state).includes(miniBoard)) {
    throw new Error(`Mini-board ${miniBoard} is not available to the computer.`);
  }

  let bestSquare = -1;
  let bestScore = -Infinity;
  const evaluate = createEvaluator();
  for (let square = 0; square < board.length; square += 1) {
    if (!canPlayUltimateMove(state, miniBoard, square)) {
      continue;
    }
    const nextBoard = placeMark(board, square, mark);
    const localScore = evaluate(nextBoard, otherMark(mark), mark);
    const closesForComputer = winningMove(board, square, mark);
    const score =
      localScore * 20 +
      (closesForComputer ? macroScore(state, miniBoard, mark) : 0);
    if (score > bestScore) {
      bestSquare = square;
      bestScore = score;
    }
  }

  if (bestSquare < 0) {
    throw new Error(`The computer cannot move on mini-board ${miniBoard}.`);
  }
  return bestSquare;
}
