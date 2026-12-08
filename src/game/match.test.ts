import { describe, expect, it } from "vitest";

import { BOMB_CHANCE } from "./bomb";
import type { Board } from "./board";
import type { Rng } from "./rng";
import {
  type MatchState,
  createMatch,
  getMatchResult,
  isMatchFinished,
  placeMark,
  quitMatch,
  resolvePendingBomb,
  rollForTurn,
} from "./match";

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

function newMatch(rng: Rng = constant(1)): MatchState {
  return createMatch({ aliasX: "Ada", aliasO: "Grace", rng });
}

/**
 * Play the listed squares assuming every turn's roll misses. The first move is
 * placed directly because the opening placement is bomb-free.
 */
function playNoBombMoves(moves: ReadonlyArray<number>): MatchState {
  return moves.reduce<MatchState>(
    (state, square, index) =>
      index === 0 ? placeMark(state, square) : placeMark(rollForTurn(state), square),
    newMatch(constant(1)),
  );
}

function boardOf(state: MatchState): Board {
  return state.board;
}

const DRAW_MOVES: ReadonlyArray<number> = [0, 4, 8, 2, 6, 3, 5, 7, 1];

describe("createMatch", () => {
  it("starts X on an empty board awaiting a bomb-free placement", () => {
    const state = newMatch();

    expect(state.aliasX).toBe("Ada");
    expect(state.aliasO).toBe("Grace");
    expect(boardOf(state)).toEqual([null, null, null, null, null, null, null, null, null]);
    expect(state.activeMark).toBe("X");
    expect(state.phase).toBe("awaiting-placement");
    expect(state.pendingBomb).toBeNull();
    expect(state.detonations).toEqual([]);
    expect(state.bombStats).toEqual({
      X: { blownUp: 0, survived: 0 },
      O: { blownUp: 0, survived: 0 },
    });
    expect(state.outcome).toBeNull();
    expect(state.placements).toBe(0);
    expect(isMatchFinished(state)).toBe(false);
    expect(getMatchResult(state)).toBeNull();
  });

  it("never samples the RNG for the first placement", () => {
    const state = createMatch({
      aliasX: "Ada",
      aliasO: "Grace",
      rng: () => {
        throw new Error("the opening placement must not roll");
      },
    });

    const placed = placeMark(state, 4);

    expect(placed.board[4]).toBe("X");
    expect(placed.phase).toBe("awaiting-roll");
    expect(placed.activeMark).toBe("O");
    expect(placed.detonations).toEqual([]);
    expect(placed.pendingBomb).toBeNull();
  });

  it("refuses a bomb roll before the first placement", () => {
    expect(() => rollForTurn(newMatch())).toThrow(/once at the start of a turn/i);
  });

  it("does not mutate the created state when the first mark lands", () => {
    const state = newMatch();

    const placed = placeMark(state, 4);

    expect(state.board).toEqual([null, null, null, null, null, null, null, null, null]);
    expect(state.placements).toBe(0);
    expect(placed.board).not.toBe(state.board);
  });
});

describe("the first placement is bomb-free", () => {
  it("places the opening mark even when every later roll detonates", () => {
    const state = newMatch(constant(0));

    const placed = placeMark(state, 4);

    expect(placed.board[4]).toBe("X");
    expect(placed.detonations).toEqual([]);
    expect(placed.pendingBomb).toBeNull();
    expect(placed.phase).toBe("awaiting-roll");
  });

  it("detonates on the second turn when every sample is zero", () => {
    const placed = placeMark(newMatch(constant(0)), 4);

    const rolled = rollForTurn(placed);

    expect(rolled.phase).toBe("awaiting-bomb");
    expect(rolled.pendingBomb).toEqual({ square: 0, outcome: "fizzle" });
    expect(rolled.detonations).toEqual([]);
    expect(rolled.board[4]).toBe("X");
  });
});

describe("the shared bomb chance boundary", () => {
  const cases: Array<[string, number, "awaiting-bomb" | "awaiting-placement"]> = [
    ["just inside the chance", 0.2499, "awaiting-bomb"],
    ["exactly the chance", BOMB_CHANCE, "awaiting-placement"],
    ["just outside the chance", 0.2501, "awaiting-placement"],
    ["a forced 1.0", 1, "awaiting-placement"],
  ];

  it.each(cases)("classifies a sample %s", (_label, sample, expectedPhase) => {
    const placed = placeMark(newMatch(sequence([sample, 4 / 9])), 4);

    const rolled = rollForTurn(placed);

    expect(rolled.phase).toBe(expectedPhase);
  });

  it("never detonates from a forced 1.0 source on any turn", () => {
    let state = placeMark(newMatch(constant(1)), 4);

    state = placeMark(rollForTurn(state), 0);
    state = placeMark(rollForTurn(state), 8);
    state = placeMark(rollForTurn(state), 2);

    expect(state.detonations).toEqual([]);
    expect(state.pendingBomb).toBeNull();
    expect(state.phase).toBe("awaiting-roll");
  });
});

describe("turn ordering", () => {
  it("samples exactly once when a turn's roll misses", () => {
    let samples = 0;
    const rng = (): number => {
      samples += 1;
      return 1;
    };

    let state = placeMark(newMatch(rng), 4);
    expect(samples).toBe(0);

    state = rollForTurn(state);
    expect(samples).toBe(1);
    expect(state.phase).toBe("awaiting-placement");

    expect(() => rollForTurn(state)).toThrow(/once at the start of a turn/i);
    expect(samples).toBe(1);
  });

  it("rejects a placement before the turn's roll", () => {
    const placed = placeMark(newMatch(), 4);

    expect(placed.phase).toBe("awaiting-roll");
    expect(() => placeMark(placed, 0)).toThrow(/roll for a bomb/i);
  });

  it("alternates the active mark after a placement", () => {
    let state = placeMark(newMatch(), 4);
    expect(state.activeMark).toBe("O");

    state = placeMark(rollForTurn(state), 0);
    expect(state.activeMark).toBe("X");

    state = placeMark(rollForTurn(state), 8);
    expect(state.activeMark).toBe("O");
  });

  it("keeps the same active mark after a committed bomb", () => {
    const placed = placeMark(newMatch(sequence([0, 4 / 9])), 4);

    const committed = resolvePendingBomb(rollForTurn(placed));

    expect(committed.activeMark).toBe("O");
    expect(committed.phase).toBe("awaiting-placement");
  });
});

describe("a pending bomb", () => {
  it("fixes a hit at roll time without removing the mark yet", () => {
    const placed = placeMark(newMatch(sequence([0, 4 / 9])), 4);

    const rolled = rollForTurn(placed);

    expect(rolled.phase).toBe("awaiting-bomb");
    expect(rolled.pendingBomb).toEqual({ square: 4, outcome: "hit", mark: "X" });
    expect(rolled.board[4]).toBe("X");
    expect(rolled.detonations).toEqual([]);
    expect(placed.board[4]).toBe("X");
  });

  it("rejects a placement until the bomb is committed", () => {
    const rolled = rollForTurn(placeMark(newMatch(sequence([0, 4 / 9])), 4));

    expect(() => placeMark(rolled, 0)).toThrow(/bomb is pending/i);
    expect(rolled.board[0]).toBeNull();
    expect(rolled.board[4]).toBe("X");
  });

  it("rejects a second bomb roll while a bomb is pending", () => {
    const rolled = rollForTurn(placeMark(newMatch(sequence([0, 4 / 9])), 4));

    expect(() => rollForTurn(rolled)).toThrow(/once at the start of a turn/i);
  });

  it("commits a hit exactly once and records the detonation", () => {
    const rolled = rollForTurn(placeMark(newMatch(sequence([0, 4 / 9])), 4));

    const committed = resolvePendingBomb(rolled);

    expect(committed.board[4]).toBeNull();
    expect(committed.pendingBomb).toBeNull();
    expect(committed.phase).toBe("awaiting-placement");
    expect(committed.detonations).toEqual([{ square: 4, outcome: "hit", mark: "X" }]);
    expect(committed.bombStats).toEqual({
      X: { blownUp: 1, survived: 0 },
      O: { blownUp: 0, survived: 1 },
    });
    expect(() => resolvePendingBomb(committed)).toThrow(/no bomb is pending/i);
  });

  it("commits a fizzle exactly once without changing the board", () => {
    const rolled = rollForTurn(placeMark(newMatch(sequence([0, 0])), 4));

    const committed = resolvePendingBomb(rolled);

    expect(committed.board).toEqual(rolled.board);
    expect(committed.board).not.toBe(rolled.board);
    expect(committed.detonations).toEqual([{ square: 0, outcome: "fizzle" }]);
    expect(committed.bombStats).toEqual({
      X: { blownUp: 0, survived: 1 },
      O: { blownUp: 0, survived: 1 },
    });
    expect(() => resolvePendingBomb(committed)).toThrow(/no bomb is pending/i);
  });

  it("does not mutate the pre-commit state", () => {
    const rolled = rollForTurn(placeMark(newMatch(sequence([0, 4 / 9])), 4));

    const committed = resolvePendingBomb(rolled);

    expect(rolled.board[4]).toBe("X");
    expect(rolled.detonations).toEqual([]);
    expect(rolled.pendingBomb).toEqual({ square: 4, outcome: "hit", mark: "X" });
    expect(committed.board).not.toBe(rolled.board);
  });

  it("rejects a commit when no bomb is pending", () => {
    expect(() => resolvePendingBomb(newMatch())).toThrow(/no bomb is pending/i);
    expect(() => resolvePendingBomb(placeMark(newMatch(), 4))).toThrow(/no bomb is pending/i);
  });
});

describe("win detection", () => {
  const NEAR_WIN: ReadonlyArray<number> = [0, 3, 1, 4];

  it("finishes immediately when a placement completes a line", () => {
    const beforeWin = playNoBombMoves(NEAR_WIN);

    const finished = placeMark(rollForTurn(beforeWin), 2);

    expect(finished.phase).toBe("finished");
    expect(finished.outcome).toBe("X");
    expect(isMatchFinished(finished)).toBe(true);
    const result = getMatchResult(finished);
    expect(result).not.toBeNull();
    expect(result?.outcome).toBe("X");
    expect(result?.detonations).toEqual([]);
  });

  it("refuses every later action so a completed line can never be undone", () => {
    const finished = playNoBombMoves([...NEAR_WIN, 2]);

    expect(() => rollForTurn(finished)).toThrow(/finished/i);
    expect(() => placeMark(finished, 5)).toThrow(/finished/i);
    expect(() => resolvePendingBomb(finished)).toThrow(/finished/i);
    expect(() => quitMatch(finished)).toThrow(/finished/i);
    expect(getMatchResult(finished)?.outcome).toBe("X");
  });

  it("refuses a bomb request after a win and keeps the result intact", () => {
    const won = placeMark(rollForTurn(playNoBombMoves(NEAR_WIN)), 2);

    expect(() => rollForTurn(won)).toThrow(/finished/i);

    const result = getMatchResult(won);
    expect(result?.outcome).toBe("X");
    expect(result?.detonations).toEqual([]);
  });
});

describe("draw detection", () => {
  it("declares a draw only after the ninth mark fills the board", () => {
    const beforeFinalMove = playNoBombMoves(DRAW_MOVES.slice(0, 8));

    expect(beforeFinalMove.phase).toBe("awaiting-roll");
    expect(isMatchFinished(beforeFinalMove)).toBe(false);

    const finished = placeMark(rollForTurn(beforeFinalMove), 1);

    expect(finished.phase).toBe("finished");
    expect(finished.outcome).toBe("draw");
    expect(getMatchResult(finished)?.outcome).toBe("draw");
  });

  it("does not treat a fizzle on the last empty square as a draw", () => {
    const eightMarks = playNoBombMoves(DRAW_MOVES.slice(0, 8));

    const rolled = rollForTurn({
      ...eightMarks,
      rng: sequence([0, 1 / 9]),
    });
    const committed = resolvePendingBomb(rolled);

    expect(committed.detonations).toEqual([{ square: 1, outcome: "fizzle" }]);
    expect(isMatchFinished(committed)).toBe(false);
    expect(getMatchResult(committed)).toBeNull();

    const finished = placeMark(committed, 1);
    expect(finished.outcome).toBe("draw");
  });
});

describe("bomb counters in a finished result", () => {
  it("counts one fizzle as a survival for both players", () => {
    // X:4, O misses and plays 0, X's roll fizzles on 1, X:3, O misses and
    // plays 2, X misses and plays 5 for the 3-4-5 win.
    const rng = sequence([1, 0, 1 / 9, 1, 1]);
    let state = placeMark(newMatch(rng), 4);
    state = placeMark(rollForTurn(state), 0);
    state = resolvePendingBomb(rollForTurn(state));
    state = placeMark(state, 3);
    state = placeMark(rollForTurn(state), 2);
    const finished = placeMark(rollForTurn(state), 5);

    const result = getMatchResult(finished);
    expect(result).not.toBeNull();
    expect(result).toMatchObject({
      aliasX: "Ada",
      aliasO: "Grace",
      outcome: "X",
      detonations: [{ square: 1, outcome: "fizzle" }],
      bombStats: {
        X: { blownUp: 0, survived: 1 },
        O: { blownUp: 0, survived: 1 },
      },
    });
  });

  it("counts both players being hit toward blownUp and the opponent's survived", () => {
    const rng = sequence([1, 0, 0, 0, 4 / 9, 1, 1, 1]);
    let state = placeMark(newMatch(rng), 4);
    state = placeMark(rollForTurn(state), 0);

    // X's bomb removes O's mark at 0; X starts a new line at 8.
    state = resolvePendingBomb(rollForTurn(state));
    state = placeMark(state, 8);

    // O's bomb removes X's mark at 4.
    state = resolvePendingBomb(rollForTurn(state));
    state = placeMark(state, 2);

    // X completes the 6-7-8 row.
    state = placeMark(rollForTurn(state), 6);
    state = placeMark(rollForTurn(state), 3);
    const finished = placeMark(rollForTurn(state), 7);

    const result = getMatchResult(finished);
    expect(result).not.toBeNull();
    expect(result?.outcome).toBe("X");
    expect(result?.detonations).toEqual([
      { square: 0, outcome: "hit", mark: "O" },
      { square: 4, outcome: "hit", mark: "X" },
    ]);
    expect(result?.bombStats).toEqual({
      X: { blownUp: 1, survived: 1 },
      O: { blownUp: 1, survived: 1 },
    });
  });

  it("returns fresh detonation and counter objects to the caller", () => {
    const finished = placeMark(rollForTurn(playNoBombMoves(DRAW_MOVES.slice(0, 8))), 1);
    const result = getMatchResult(finished);

    expect(result).not.toBeNull();
    result!.detonations.push({ square: 0, outcome: "fizzle" });
    result!.bombStats.X.blownUp = 99;
    result!.bombStats.O.survived = 99;

    const again = getMatchResult(finished);
    expect(again?.detonations).toEqual([]);
    expect(again?.bombStats).toEqual({
      X: { blownUp: 0, survived: 0 },
      O: { blownUp: 0, survived: 0 },
    });
  });
});

describe("quit", () => {
  it("abandons a live match without a MatchResult", () => {
    const live = playNoBombMoves([0, 3]);

    const abandoned = quitMatch(live);

    expect(abandoned.phase).toBe("abandoned");
    expect(isMatchFinished(abandoned)).toBe(false);
    expect(abandoned.outcome).toBeNull();
    expect(getMatchResult(abandoned)).toBeNull();
    expect(live.phase).toBe("awaiting-roll");
  });

  it("abandons a turn with a pending bomb without recording it", () => {
    const rolled = rollForTurn(placeMark(newMatch(sequence([0, 4 / 9])), 4));

    const abandoned = quitMatch(rolled);

    expect(abandoned.phase).toBe("abandoned");
    expect(abandoned.pendingBomb).toBeNull();
    expect(abandoned.detonations).toEqual([]);
    expect(getMatchResult(abandoned)).toBeNull();
  });

  it("refuses all play after quitting", () => {
    const abandoned = quitMatch(playNoBombMoves([0]));

    expect(() => rollForTurn(abandoned)).toThrow(/abandoned/i);
    expect(() => placeMark(abandoned, 1)).toThrow(/abandoned/i);
    expect(() => resolvePendingBomb(abandoned)).toThrow(/abandoned/i);
  });

  it("cannot erase a finished result", () => {
    const finished = placeMark(rollForTurn(playNoBombMoves([0, 3, 1, 4])), 2);

    expect(finished.outcome).toBe("X");
    expect(() => quitMatch(finished)).toThrow(/finished/i);
    expect(getMatchResult(finished)?.outcome).toBe("X");
  });
});
