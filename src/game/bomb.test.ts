import { describe, expect, it } from "vitest";

import { type Board, createBoard, isDraw, placeMark, removeMark } from "./board";
import {
  BOMB_CHANCE,
  DETONATION_SQUARE_COUNT,
  bombEventAt,
  detonate,
  resolveBomb,
  rollBomb,
  selectDetonationSquare,
  shouldDetonate,
} from "./bomb";
import type { Rng } from "./rng";

function sequence(values: ReadonlyArray<number>): Rng {
  let index = 0;
  return () => {
    const value = values[index];
    if (value === undefined) {
      throw new Error("RNG sequence exhausted");
    }
    index += 1;
    return value;
  };
}

function constant(value: number): Rng {
  return () => value;
}

function boardWith(marks: ReadonlyArray<readonly [square: number, mark: "X" | "O"]>): Board {
  return marks.reduce<Board>(
    (board, [square, mark]) => placeMark(board, square, mark),
    createBoard(),
  );
}

describe("BOMB_CHANCE", () => {
  it("is exactly one quarter", () => {
    expect(BOMB_CHANCE).toBe(0.25);
  });
});

describe("shouldDetonate", () => {
  const cases: Array<[string, number, boolean]> = [
    ["0.0", 0, true],
    ["0.2499", 0.2499, true],
    ["0.25", 0.25, false],
    ["0.2501", 0.2501, false],
    ["0.999", 0.999, false],
    ["1.0", 1, false],
  ];

  it.each(cases)("treats %s as detonate=%s", (_label, sample, expected) => {
    expect(shouldDetonate(constant(sample))).toBe(expected);
  });
});

describe("selectDetonationSquare", () => {
  it("maps the midpoint of each ninth to its own square", () => {
    const rng = sequence(Array.from({ length: DETONATION_SQUARE_COUNT }, (_, index) => (index + 0.5) / 9));

    const squares = Array.from({ length: DETONATION_SQUARE_COUNT }, () => selectDetonationSquare(rng));

    expect(squares).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });

  const boundaries: Array<[string, number, number]> = [
    ["below the first boundary", 0, 0],
    ["inside the first ninth", 0.1, 0],
    ["lower edge of square 1", 1 / 9, 1],
    ["lower edge of square 2", 2 / 9, 2],
    ["lower edge of square 3", 3 / 9, 3],
    ["lower edge of square 4", 4 / 9, 4],
    ["lower edge of square 5", 5 / 9, 5],
    ["lower edge of square 6", 6 / 9, 6],
    ["lower edge of square 7", 7 / 9, 7],
    ["lower edge of square 8", 8 / 9, 8],
    ["near one", 0.999999, 8],
    ["exactly one", 1, 8],
    ["negative", -0.1, 0],
    ["NaN", Number.NaN, 0],
    ["positive infinity", Number.POSITIVE_INFINITY, 0],
    ["negative infinity", Number.NEGATIVE_INFINITY, 0],
  ];

  it.each(boundaries)("maps a sample %s inside 0-8", (_label, sample, expected) => {
    const square = selectDetonationSquare(constant(sample));

    expect(square).toBe(expected);
    expect(Number.isInteger(square)).toBe(true);
    expect(square).toBeGreaterThanOrEqual(0);
    expect(square).toBeLessThanOrEqual(8);
  });
});

describe("rollBomb", () => {
  const noBombSamples: Array<[string, number]> = [
    ["0.25", 0.25],
    ["0.2501", 0.2501],
    ["0.999", 0.999],
    ["1.0", 1],
  ];

  it.each(noBombSamples)("returns null and consumes only the chance sample at %s", (_label, sample) => {
    // A second sampled value would throw, proving the target is not drawn on a miss.
    expect(rollBomb(boardWith([[4, "X"]]), sequence([sample]))).toBeNull();
  });

  it("detonates on the lowest sample and targets the first square", () => {
    const event = rollBomb(createBoard(), sequence([0, 0]));

    expect(event).toEqual({ square: 0, outcome: "fizzle" });
  });

  it("detonates just inside the boundary and uses the second sample for its target", () => {
    const event = rollBomb(createBoard(), sequence([0.2499, 8 / 9]));

    expect(event).toEqual({ square: 8, outcome: "fizzle" });
  });

  it("reports a hit with the mark at roll time without applying the removal", () => {
    const board = boardWith([[4, "X"]]);

    const event = rollBomb(board, sequence([0, 4 / 9]));

    expect(event).toEqual({ square: 4, outcome: "hit", mark: "X" });
    expect(board[4]).toBe("X");
  });

  it("reports the O mark when the target square holds O", () => {
    const board = boardWith([
      [0, "X"],
      [4, "O"],
    ]);

    const event = rollBomb(board, sequence([0.1, 4 / 9]));

    expect(event).toEqual({ square: 4, outcome: "hit", mark: "O" });
  });

  it("reports a fizzle on an empty square and leaves the board untouched", () => {
    const board = boardWith([[4, "X"]]);
    const before = board.slice();

    const event = rollBomb(board, sequence([0, 0]));

    expect(event).toEqual({ square: 0, outcome: "fizzle" });
    expect(event).not.toHaveProperty("mark");
    expect(board).toEqual(before);
  });
});

describe("bombEventAt", () => {
  it("fixes a hit event with the removed mark", () => {
    const board = boardWith([[2, "X"]]);

    expect(bombEventAt(board, 2)).toEqual({ square: 2, outcome: "hit", mark: "X" });
  });

  it("fixes a fizzle event with no mark property", () => {
    const event = bombEventAt(createBoard(), 5);

    expect(event).toEqual({ square: 5, outcome: "fizzle" });
    expect(event).not.toHaveProperty("mark");
  });

  it("rejects an invalid square", () => {
    expect(() => bombEventAt(createBoard(), -1)).toThrow(RangeError);
    expect(() => bombEventAt(createBoard(), 3.5)).toThrow(RangeError);
  });
});

describe("detonate", () => {
  it("removes the mark on an occupied square and reports a hit", () => {
    const board = boardWith([
      [0, "O"],
      [4, "X"],
    ]);

    const result = detonate(board, 4);

    expect(result.event).toEqual({ square: 4, outcome: "hit", mark: "X" });
    expect(result.board[4]).toBeNull();
    expect(result.board[0]).toBe("O");
    expect(board[4]).toBe("X");
  });

  it("returns a fizzle with no board change on an empty square", () => {
    const board = boardWith([[4, "X"]]);

    const result = detonate(board, 0);

    expect(result.event).toEqual({ square: 0, outcome: "fizzle" });
    expect(result.board).toEqual(board);
    expect(result.board).not.toBe(board);
    expect(board[4]).toBe("X");
  });

  it("does not turn a fizzle on the final empty square into a draw", () => {
    const nearlyFull = boardWith([
      [0, "X"],
      [8, "X"],
      [6, "X"],
      [5, "X"],
      [4, "O"],
      [2, "O"],
      [3, "O"],
      [7, "O"],
    ]);

    const result = detonate(nearlyFull, 1);

    expect(result.event).toEqual({ square: 1, outcome: "fizzle" });
    expect(isDraw(result.board)).toBe(false);
  });

  it("removes exactly one mark", () => {
    const board = boardWith([
      [0, "O"],
      [4, "X"],
      [8, "X"],
    ]);

    const result = detonate(board, 4);

    expect(result.board).toEqual(["O", null, null, null, null, null, null, null, "X"]);
  });
});

describe("resolveBomb", () => {
  it("commits a rolled hit exactly once without mutating the caller's board", () => {
    const board = boardWith([[4, "X"]]);
    const event = rollBomb(board, sequence([0, 4 / 9]));

    expect(event).not.toBeNull();
    const committed = resolveBomb(board, event!);

    expect(committed[4]).toBeNull();
    expect(board[4]).toBe("X");
  });

  it("commits a fizzle as an unchanged copy", () => {
    const board = boardWith([[4, "X"]]);
    const event = rollBomb(board, sequence([0, 0]));

    expect(event).not.toBeNull();
    const committed = resolveBomb(board, event!);

    expect(committed).toEqual(board);
    expect(committed).not.toBe(board);
  });

  it("refuses to remove a different mark than the one fixed at roll time", () => {
    const board = boardWith([[4, "X"]]);
    const event = rollBomb(board, sequence([0, 4 / 9]));
    const changedBoard = removeMark(board, 4);

    expect(event).not.toBeNull();
    expect(() => resolveBomb(changedBoard, event!)).toThrow(/no longer holds/i);
  });
});
