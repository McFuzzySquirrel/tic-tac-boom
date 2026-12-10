import { describe, expect, it } from "vitest";

import {
  ULTIMATE_BOARD_COUNT,
  canPlayUltimateMove,
  createUltimateBoard,
  getMiniBoardResult,
  getPlayableMiniBoards,
  getUltimateOutcome,
  playUltimateMove,
  type MiniBoardResult,
  type UltimateBoardState,
} from "./ultimate-board";
import { createBoard, placeMark, type Board } from "./board";

type Move = readonly [miniBoard: number, square: number, mark: "X" | "O"];

function playMoves(moves: ReadonlyArray<Move>): UltimateBoardState {
  return moves.reduce<UltimateBoardState>(
    (state, [miniBoard, square, mark]) => playUltimateMove(state, miniBoard, square, mark),
    createUltimateBoard(),
  );
}

function localBoard(marks: ReadonlyArray<readonly [number, "X" | "O"]>): Board {
  return marks.reduce<Board>(
    (board, [square, mark]) => placeMark(board, square, mark),
    createBoard(),
  );
}

describe("createUltimateBoard", () => {
  it("creates nine independent empty mini-boards and allows a free opening choice", () => {
    const state = createUltimateBoard();

    expect(ULTIMATE_BOARD_COUNT).toBe(9);
    expect(state.miniBoards).toHaveLength(9);
    expect(state.miniBoards.every((board) => board.every((cell) => cell === null))).toBe(true);
    expect(new Set(state.miniBoards).size).toBe(9);
    expect(state.miniBoardResults).toEqual(Array<MiniBoardResult>(9).fill(null));
    expect(state.targetMiniBoard).toBeNull();
    expect(state.outcome).toBeNull();
    expect(getPlayableMiniBoards(state)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });
});

describe("getMiniBoardResult", () => {
  it.each([
    ["row", [0, 1, 2]],
    ["column", [0, 3, 6]],
    ["diagonal", [0, 4, 8]],
  ] as const)("claims a mini-board after an X %s", (_label, squares) => {
    const board = squares.reduce<Board>(
      (current, square) => placeMark(current, square, "X"),
      createBoard(),
    );

    expect(getMiniBoardResult(board)).toBe("X");
  });

  it("returns O for a completed line", () => {
    expect(getMiniBoardResult(localBoard([[2, "O"], [4, "O"], [6, "O"]]))).toBe("O");
  });

  it("keeps a partial mini-board open", () => {
    expect(getMiniBoardResult(localBoard([[0, "X"], [1, "X"]]))).toBeNull();
  });

  it("closes a full mini-board without a line as neutral", () => {
    const draw = [
      [0, "X"], [1, "X"], [2, "O"],
      [3, "O"], [4, "O"], [5, "X"],
      [6, "X"], [7, "O"], [8, "X"],
    ] as const;

    expect(getMiniBoardResult(localBoard(draw))).toBe("draw");
  });
});

describe("getUltimateOutcome", () => {
  it.each([
    ["row", ["X", "X", "X", null, "O", null, null, null, null]],
    ["column", ["O", null, "X", "O", null, null, "O", "X", null]],
    ["diagonal", ["X", "O", null, null, "X", "O", null, null, "X"]],
  ] as const)("detects a macro-board %s", (_label, results) => {
    expect(getUltimateOutcome(results)).toBe(results[0]);
  });

  it("does not count neutral mini-boards toward a macro-board line", () => {
    expect(getUltimateOutcome(["X", "draw", "X", null, null, null, null, null, null])).toBeNull();
  });

  it("draws only after all nine mini-boards close without a macro winner", () => {
    const partial: MiniBoardResult[] = ["X", "X", "draw", "O", "O", "X", "X", "draw", null];
    const complete: MiniBoardResult[] = ["X", "X", "draw", "O", "O", "X", "X", "draw", "O"];

    expect(getUltimateOutcome(partial)).toBeNull();
    expect(getUltimateOutcome(complete)).toBe("draw");
  });
});

describe("playUltimateMove", () => {
  it("keeps the selected mini-board active and leaves the previous state unchanged", () => {
    const initial = createUltimateBoard();

    const next = playUltimateMove(initial, 3, 5, "X");

    expect(next.targetMiniBoard).toBe(3);
    expect(getPlayableMiniBoards(next)).toEqual([3]);
    expect(next.miniBoards[3]?.[5]).toBe("X");
    expect(initial.miniBoards[3]?.[5]).toBeNull();
    expect(initial.miniBoardResults).toEqual(Array<MiniBoardResult>(9).fill(null));
  });

  it("rejects a move outside the active mini-board", () => {
    const state = playUltimateMove(createUltimateBoard(), 0, 2, "X");

    expect(canPlayUltimateMove(state, 0, 0)).toBe(true);
    expect(canPlayUltimateMove(state, 1, 0)).toBe(false);
    expect(() => playUltimateMove(state, 1, 0, "O")).toThrow(/not available/i);
  });

  it("allows any open mini-board after the active board is claimed", () => {
    const state = playMoves([
      [1, 0, "X"], [1, 3, "O"], [1, 1, "X"], [1, 4, "O"], [1, 2, "X"],
    ]);

    expect(state.miniBoardResults[1]).toBe("X");
    expect(state.targetMiniBoard).toBeNull();
    expect(getPlayableMiniBoards(state)).toEqual([0, 2, 3, 4, 5, 6, 7, 8]);
    expect(canPlayUltimateMove(state, 1, 0)).toBe(false);
    expect(canPlayUltimateMove(state, 2, 0)).toBe(true);
  });

  it("allows another board to be chosen after a draw", () => {
    const state = playMoves([
      [0, 0, "X"], [0, 1, "O"], [0, 2, "X"],
      [0, 4, "O"], [0, 3, "X"], [0, 5, "O"],
      [0, 7, "X"], [0, 6, "O"], [0, 8, "X"],
    ]);

    expect(state.miniBoardResults[0]).toBe("draw");
    expect(state.targetMiniBoard).toBeNull();
    expect(getPlayableMiniBoards(state)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("rejects invalid board addresses and occupied local cells", () => {
    const state = playUltimateMove(createUltimateBoard(), 4, 4, "X");

    expect(() => playUltimateMove(state, 9, 0, "O")).toThrow(RangeError);
    expect(canPlayUltimateMove(state, -1, 0)).toBe(false);
    expect(canPlayUltimateMove(state, 4, 9)).toBe(false);
    expect(canPlayUltimateMove(state, 4, 4)).toBe(false);
  });
});
