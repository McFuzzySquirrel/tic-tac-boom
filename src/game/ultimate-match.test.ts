import { describe, expect, it } from "vitest";

import { createBoard, placeMark } from "./board";
import {
  chooseUltimateMiniBoard,
  createUltimateMatch,
  getUltimateMatchResult,
  placeUltimateMark,
  quitUltimateMatch,
  resolveUltimatePendingBomb,
  rollForUltimateTurn,
  type UltimateMatchState,
} from "./ultimate-match";
import { type MiniBoardResult } from "./ultimate-board";

function emptyMatch(rng: () => number = () => 0.9): UltimateMatchState {
  return createUltimateMatch({ aliasX: "Alice", aliasO: "Bob", rng });
}

describe("createUltimateMatch", () => {
  it("starts X at a free board choice without rolling for a bomb", () => {
    let rolls = 0;
    const state = emptyMatch(() => {
      rolls += 1;
      return 0.9;
    });

    expect(state.activeMark).toBe("X");
    expect(state.phase).toBe("awaiting-board-choice");
    expect(state.selectedMiniBoard).toBeNull();
    expect(rolls).toBe(0);
    expect(getUltimateMatchResult(state)).toBeNull();
  });
});

describe("Ultimate turn sequencing", () => {
  it("routes the next player and keeps the opening placement bomb-free", () => {
    let rolls = 0;
    let state = emptyMatch(() => {
      rolls += 1;
      return 0.9;
    });

    state = chooseUltimateMiniBoard(state, 3);
    state = placeUltimateMark(state, 5);

    expect(state.activeMark).toBe("O");
    expect(state.selectedMiniBoard).toBe(5);
    expect(state.phase).toBe("awaiting-roll");
    expect(rolls).toBe(0);

    state = rollForUltimateTurn(state);
    expect(rolls).toBe(1);
    expect(state.phase).toBe("awaiting-placement");
  });

  it("requires a free-board choice before rolling when the routed board is closed", () => {
    const base = emptyMatch();
    const results: MiniBoardResult[] = ["X", null, null, null, null, null, null, null, null];
    const state: UltimateMatchState = {
      ...base,
      board: {
        ...base.board,
        miniBoardResults: results,
        targetMiniBoard: 0,
      },
      activeMark: "O",
      phase: "awaiting-board-choice",
      placements: 1,
    };

    expect(() => rollForUltimateTurn(state)).toThrow(/selecting the turn's mini-board/i);
    const selected = chooseUltimateMiniBoard(state, 4);
    expect(selected.selectedMiniBoard).toBe(4);
    expect(selected.phase).toBe("awaiting-roll");
    expect(rollForUltimateTurn(selected).phase).toBe("awaiting-placement");
  });

  it("confines bomb targeting and commitment to the selected open mini-board", () => {
    const samples = [0, 0.4];
    const rng = () => samples.shift() ?? 0.9;
    let state = chooseUltimateMiniBoard(emptyMatch(rng), 0);
    state = placeUltimateMark(state, 2);
    const beforeRoll = state;

    state = rollForUltimateTurn(state);
    expect(state.phase).toBe("awaiting-bomb");
    expect(state.pendingBomb).toEqual({
      miniBoard: 2,
      event: { square: 3, outcome: "fizzle" },
    });
    expect(() => placeUltimateMark(state, 0)).toThrow(/pending/i);

    state = resolveUltimatePendingBomb(state);
    expect(state.phase).toBe("awaiting-placement");
    expect(state.board.miniBoards[2]).toEqual(beforeRoll.board.miniBoards[2]);
    expect(state.board.miniBoards[0]).toEqual(beforeRoll.board.miniBoards[0]);
    expect(beforeRoll.pendingBomb).toBeNull();
    expect(state.detonations).toEqual([{ square: 3, outcome: "fizzle" }]);
    expect(state.bombStats).toEqual({
      X: { blownUp: 0, survived: 1 },
      O: { blownUp: 0, survived: 1 },
    });
    expect(() => resolveUltimatePendingBomb(state)).toThrow(/no bomb is pending/i);
  });

  it("counts a hit against the mark owner while leaving the other player survived", () => {
    const samples: number[] = [];
    let detonateNow = false;
    let state = emptyMatch(() => {
      if (!detonateNow) {
        return 0.9;
      }
      return samples.shift() ?? 0.9;
    });

    const moves = [
      [1, 2],
      [2, 1],
      [1, 0],
      [0, 4],
      [4, 3],
      [3, 2],
      [2, 4],
    ] as const;
    for (const [miniBoard, square] of moves) {
      if (state.phase === "awaiting-board-choice") {
        state = chooseUltimateMiniBoard(state, miniBoard);
      }
      if (state.phase === "awaiting-roll") {
        state = rollForUltimateTurn(state);
      }
      state = placeUltimateMark(state, square);
    }

    expect(state.selectedMiniBoard).toBe(4);
    samples.push(0, 0.4);
    detonateNow = true;
    state = rollForUltimateTurn(state);
    expect(state.pendingBomb).toEqual({
      miniBoard: 4,
      event: { square: 3, outcome: "hit", mark: "X" },
    });

    state = resolveUltimatePendingBomb(state);
    expect(state.board.miniBoards[4]?.[3]).toBeNull();
    expect(state.bombStats).toEqual({
      X: { blownUp: 1, survived: 0 },
      O: { blownUp: 0, survived: 1 },
    });
  });

  it("adapts a macro win to MatchResult and rejects actions after finishing", () => {
    const base = emptyMatch();
    const local = createBoard();
    const wonLocally = placeMark(placeMark(local, 0, "X"), 1, "X");
    const miniBoards = base.board.miniBoards.slice();
    miniBoards[2] = wonLocally;
    const state: UltimateMatchState = {
      ...base,
      board: {
        ...base.board,
        miniBoards,
        miniBoardResults: ["X", "X", null, null, null, null, null, null, null],
      },
      activeMark: "X",
      phase: "awaiting-placement",
      selectedMiniBoard: 2,
      placements: 8,
    };

    const finished = placeUltimateMark(state, 2);
    const result = getUltimateMatchResult(finished);

    expect(finished.phase).toBe("finished");
    expect(finished.outcome).toBe("X");
    expect(result).toEqual({
      aliasX: "Alice",
      aliasO: "Bob",
      outcome: "X",
      detonations: [],
      bombStats: {
        X: { blownUp: 0, survived: 0 },
        O: { blownUp: 0, survived: 0 },
      },
    });
    expect(() => placeUltimateMark(finished, 3)).toThrow(/finished/i);
    expect(() => rollForUltimateTurn(finished)).toThrow(/finished/i);
  });

  it("abandons without a result and rejects further actions", () => {
    const abandoned = quitUltimateMatch(emptyMatch());

    expect(abandoned.phase).toBe("abandoned");
    expect(getUltimateMatchResult(abandoned)).toBeNull();
    expect(() => chooseUltimateMiniBoard(abandoned, 0)).toThrow(/abandoned/i);
  });
});
