import { describe, expect, it } from "vitest";

import {
  BOARD_SIZE,
  WINNING_LINES,
  canPlace,
  createBoard,
  getWinner,
  isDraw,
  isFull,
  placeMark,
  removeMark,
  type Board,
  type Mark,
} from "./board";

type Move = readonly [square: number, mark: Mark];

function replay(moves: ReadonlyArray<Move>): Board {
  return moves.reduce<Board>(
    (board, [square, mark]) => placeMark(board, square, mark),
    createBoard(),
  );
}

const DRAW_MOVES: ReadonlyArray<Move> = [
  [0, "X"],
  [4, "O"],
  [8, "X"],
  [2, "O"],
  [6, "X"],
  [3, "O"],
  [5, "X"],
  [7, "O"],
  [1, "X"],
];

const FULL_BOARD_WITH_WINNER: ReadonlyArray<Move> = [
  [0, "X"],
  [3, "O"],
  [1, "X"],
  [4, "O"],
  [2, "X"],
  [5, "X"],
  [6, "O"],
  [7, "O"],
  [8, "X"],
];

describe("createBoard", () => {
  it("creates nine empty cells", () => {
    expect(BOARD_SIZE).toBe(9);
    expect(createBoard()).toEqual([null, null, null, null, null, null, null, null, null]);
  });

  it("returns an independent array on every call", () => {
    const first = createBoard();

    expect(createBoard()).not.toBe(first);
  });
});

describe("WINNING_LINES", () => {
  it("lists exactly the three rows, three columns and two diagonals", () => {
    expect(WINNING_LINES).toEqual([
      [0, 1, 2],
      [3, 4, 5],
      [6, 7, 8],
      [0, 3, 6],
      [1, 4, 7],
      [2, 5, 8],
      [0, 4, 8],
      [2, 4, 6],
    ]);
  });
});

describe("placeMark", () => {
  it("places the mark without mutating the caller's board", () => {
    const board = createBoard();

    const next = placeMark(board, 4, "X");

    expect(next[4]).toBe("X");
    expect(board[4]).toBeNull();
    expect(next).not.toBe(board);
  });

  it("leaves every other square untouched", () => {
    const board = replay([
      [0, "X"],
      [4, "O"],
    ]);

    const next = placeMark(board, 8, "X");

    expect(next).toEqual(["X", null, null, null, "O", null, null, null, "X"]);
  });

  it("rejects an occupied square and leaves the board unchanged", () => {
    const board = replay([[4, "X"]]);
    const before = board.slice();

    expect(() => placeMark(board, 4, "O")).toThrow(/already occupied/i);
    expect(board).toEqual(before);
  });

  const invalidSquares: Array<[string, number]> = [
    ["below zero", -1],
    ["above eight", 9],
    ["fractional", 1.5],
    ["NaN", Number.NaN],
    ["positive infinity", Number.POSITIVE_INFINITY],
    ["negative infinity", Number.NEGATIVE_INFINITY],
  ];

  it.each(invalidSquares)("rejects an index %s without mutating the board", (_label, square) => {
    const board = createBoard();
    const before = board.slice();

    expect(() => placeMark(board, square, "X")).toThrow(RangeError);
    expect(board).toEqual(before);
  });
});

describe("canPlace", () => {
  it("accepts an empty valid square", () => {
    expect(canPlace(createBoard(), 0)).toBe(true);
    expect(canPlace(createBoard(), 8)).toBe(true);
  });

  it("rejects an occupied or out-of-range square", () => {
    const board = replay([[4, "X"]]);

    expect(canPlace(board, 4)).toBe(false);
    expect(canPlace(board, -1)).toBe(false);
    expect(canPlace(board, 9)).toBe(false);
    expect(canPlace(board, 1.25)).toBe(false);
  });
});

describe("getWinner", () => {
  for (const line of WINNING_LINES) {
    it(`detects X completing line ${line.join("-")}`, () => {
      const board = line.reduce<Board>((next, square) => placeMark(next, square, "X"), createBoard());

      expect(getWinner(board)).toBe("X");
    });
  }

  it("detects O completing the anti-diagonal", () => {
    const board = replay([
      [2, "O"],
      [4, "O"],
      [6, "O"],
    ]);

    expect(getWinner(board)).toBe("O");
  });

  it("returns null on an empty board", () => {
    expect(getWinner(createBoard())).toBeNull();
  });

  it("returns null for a near-win with only two marks in a line", () => {
    const board = replay([
      [0, "X"],
      [1, "X"],
      [4, "O"],
      [8, "O"],
    ]);

    expect(getWinner(board)).toBeNull();
  });

  it("returns null when a line mixes marks", () => {
    const board = replay([
      [0, "X"],
      [1, "X"],
      [2, "O"],
    ]);

    expect(getWinner(board)).toBeNull();
  });

  it("reports a winner on a full board", () => {
    const board = replay(FULL_BOARD_WITH_WINNER);

    expect(isFull(board)).toBe(true);
    expect(getWinner(board)).toBe("X");
  });

  it("does not mutate the board it inspects", () => {
    const board = replay([
      [0, "X"],
      [1, "X"],
      [2, "X"],
    ]);
    const before = board.slice();

    getWinner(board);

    expect(board).toEqual(before);
  });
});

describe("isFull", () => {
  it("is false for an empty board", () => {
    expect(isFull(createBoard())).toBe(false);
  });

  it("is false while one square remains empty", () => {
    const board = replay(DRAW_MOVES.slice(0, 8));

    expect(isFull(board)).toBe(false);
  });

  it("is true for a board holding nine marks", () => {
    expect(isFull(replay(FULL_BOARD_WITH_WINNER))).toBe(true);
  });
});

describe("isDraw", () => {
  it("is declared only after the final placement fills the board with no line", () => {
    const beforeFinalPlacement = replay(DRAW_MOVES.slice(0, 8));

    expect(isDraw(beforeFinalPlacement)).toBe(false);
    expect(getWinner(beforeFinalPlacement)).toBeNull();

    const finalBoard = placeMark(beforeFinalPlacement, 1, "X");

    expect(isFull(finalBoard)).toBe(true);
    expect(getWinner(finalBoard)).toBeNull();
    expect(isDraw(finalBoard)).toBe(true);
  });

  it("is not a draw on a full board that contains a winning line", () => {
    const board = replay(FULL_BOARD_WITH_WINNER);

    expect(isFull(board)).toBe(true);
    expect(getWinner(board)).toBe("X");
    expect(isDraw(board)).toBe(false);
  });

  it("is not a draw while a square remains empty", () => {
    expect(isDraw(replay(DRAW_MOVES.slice(0, 8)))).toBe(false);
  });
});

describe("removeMark", () => {
  it("removes exactly one mark without mutating the caller's board", () => {
    const board = replay([
      [0, "X"],
      [4, "O"],
    ]);

    const next = removeMark(board, 4);

    expect(next[4]).toBeNull();
    expect(next[0]).toBe("X");
    expect(board[4]).toBe("O");
    expect(next).not.toBe(board);
  });

  it("leaves an already-empty square unchanged", () => {
    const board = replay([[0, "X"]]);

    expect(removeMark(board, 4)).toEqual(board);
  });

  it("rejects an invalid square", () => {
    expect(() => removeMark(createBoard(), 9)).toThrow(RangeError);
  });
});
