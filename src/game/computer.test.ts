import { describe, expect, it } from "vitest";

import { createBoard, placeMark, type Mark } from "./board";
import {
  chooseComputerMiniBoard,
  chooseComputerMove,
  chooseComputerUltimateMove,
} from "./computer";
import { createUltimateBoard, type UltimateBoardState } from "./ultimate-board";

function boardFromMoves(moves: readonly (readonly [number, Mark])[]) {
  return moves.reduce((board, [square, mark]) => placeMark(board, square, mark), createBoard());
}

describe("computer move selection", () => {
  it.each([
    ["X", [[0, "X"], [1, "X"], [3, "O"], [4, "O"]], 2],
    ["O", [[0, "O"], [1, "O"], [3, "X"], [4, "X"]], 2],
  ] as const)("takes an immediate win for %s", (mark, moves, expected) => {
    const board = boardFromMoves(moves);
    expect(chooseComputerMove(board, mark)).toBe(expected);
  });

  it.each([
    ["X", [[0, "O"], [1, "O"], [3, "X"], [4, "X"]], 2],
    ["O", [[0, "X"], [1, "X"], [3, "O"], [4, "O"]], 2],
  ] as const)("blocks an immediate loss for %s", (mark, moves, expected) => {
    const board = boardFromMoves(moves);
    expect(chooseComputerMove(board, mark)).toBe(expected);
  });

  it("uses only legal moves and leaves the board unchanged", () => {
    const board = boardFromMoves([
      [0, "X"],
      [4, "O"],
      [8, "X"],
    ]);
    const before = [...board];
    const move = chooseComputerMove(board, "O");

    expect(board).toEqual(before);
    expect(board[move]).toBeNull();
  });

  it("prefers an Ultimate mini-board that completes its macro-board line", () => {
    const initial = createUltimateBoard();
    const miniBoards = initial.miniBoards.slice();
    miniBoards[2] = boardFromMoves([
      [0, "X"],
      [1, "X"],
    ]);
    const miniBoardResults = initial.miniBoardResults.slice();
    miniBoardResults[0] = "X";
    miniBoardResults[1] = "X";
    const state: UltimateBoardState = {
      ...initial,
      miniBoards,
      miniBoardResults,
    };

    expect(chooseComputerMiniBoard(state, "X")).toBe(2);
    expect(chooseComputerUltimateMove(state, 2, "X")).toBe(2);
  });

  it("respects a forced Ultimate mini-board and rejects unavailable choices", () => {
    const initial = createUltimateBoard();
    const state: UltimateBoardState = {
      ...initial,
      targetMiniBoard: 4,
    };

    expect(chooseComputerMiniBoard(state, "O")).toBe(4);
    expect(() => chooseComputerUltimateMove(state, 0, "O")).toThrow(
      "Mini-board 0 is not available to the computer.",
    );
  });
});
