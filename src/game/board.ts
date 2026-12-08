/**
 * Pure 3x3 board rules for Tic Tac Boom.
 *
 * Squares are addressed 0-8 in row-major order. Every operation returns a new
 * board; the board passed in is never mutated.
 */

export type Mark = "X" | "O";
export type Cell = Mark | null;
export type Board = readonly Cell[];

export const BOARD_SIZE = 9;
export const BOARD_WIDTH = 3;

/** The eight rows, columns and diagonals, each as three row-major indices. */
export const WINNING_LINES: readonly (readonly [number, number, number])[] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

/** A fresh, empty nine-cell board. */
export function createBoard(): Board {
  return Array.from({ length: BOARD_SIZE }, () => null);
}

/** True only for an integer square address inside 0-8. */
export function isValidSquare(square: number): boolean {
  return Number.isInteger(square) && square >= 0 && square < BOARD_SIZE;
}

function assertValidSquare(square: number): void {
  if (!isValidSquare(square)) {
    throw new RangeError(`Square must be an integer from 0 to ${BOARD_SIZE - 1}; received ${String(square)}.`);
  }
}

/** True when the square is valid and currently empty. */
export function canPlace(board: Board, square: number): boolean {
  return isValidSquare(square) && (board[square] ?? null) === null;
}

/**
 * Place a mark on an empty square and return the next board.
 * Throws for an occupied square or an address that is not an integer in 0-8.
 */
export function placeMark(board: Board, square: number, mark: Mark): Board {
  assertValidSquare(square);
  if ((board[square] ?? null) !== null) {
    throw new Error(`Square ${square} is already occupied.`);
  }

  const next = board.slice();
  next[square] = mark;
  return next;
}

/**
 * Remove a mark from a square and return the next board.
 * Removing an already-empty square is allowed and returns an unchanged copy.
 */
export function removeMark(board: Board, square: number): Board {
  assertValidSquare(square);

  const next = board.slice();
  next[square] = null;
  return next;
}

/** The mark owning any completed line, or null when there is no line. */
export function getWinner(board: Board): Mark | null {
  for (const [a, b, c] of WINNING_LINES) {
    const first = board[a] ?? null;
    if (first !== null && first === board[b] && first === board[c]) {
      return first;
    }
  }

  return null;
}

/** True when all nine squares hold a mark, regardless of a winner. */
export function isFull(board: Board): boolean {
  return board.length === BOARD_SIZE && board.every((cell) => cell !== null);
}

/** A draw exists only on a full board with no completed line. */
export function isDraw(board: Board): boolean {
  return isFull(board) && getWinner(board) === null;
}
