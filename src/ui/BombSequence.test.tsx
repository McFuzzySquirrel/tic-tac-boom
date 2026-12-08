import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { BombEvent } from "../game/bomb";
import type { Rng } from "../game/rng";
import BombSequence, {
  BOMB_BURST_MS,
  BOMB_FUSE_MS,
  BOMB_REDUCED_FUSE_MS,
  BOMB_SEQUENCE_MS,
} from "./BombSequence";
import MatchScreen from "./MatchScreen";

const HIT: BombEvent = { square: 4, outcome: "hit", mark: "X" };
const FIZZLE: BombEvent = { square: 2, outcome: "fizzle" };

function advance(ms: number): void {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

function stage(): HTMLElement | null {
  return document.querySelector<HTMLElement>(".bomb-stage");
}

function renderSequence(
  event: BombEvent,
  options: { reducedMotion?: boolean; fuseMs?: number } = {},
) {
  const onCommit = vi.fn();
  const onFinish = vi.fn();
  const view = render(
    <BombSequence
      event={event}
      reducedMotion={options.reducedMotion ?? false}
      fuseMs={options.fuseMs}
      onCommit={onCommit}
      onFinish={onFinish}
    >
      <div data-testid="stage-board">board</div>
    </BombSequence>,
  );
  return { ...view, onCommit, onFinish };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
});

describe("BombSequence timing", () => {
  it("commits exactly once at 900ms and keeps KA-BOOM through the 400ms burst", () => {
    expect(BOMB_SEQUENCE_MS).toBe(BOMB_FUSE_MS + BOMB_BURST_MS);
    expect(BOMB_SEQUENCE_MS).toBeLessThanOrEqual(1400);

    const { onCommit, onFinish } = renderSequence(HIT);

    expect(stage()?.getAttribute("data-bomb-phase")).toBe("fuse");
    expect(document.querySelector("[data-bomb-target-square='4']")).not.toBeNull();
    expect(screen.queryByText("KA-BOOM!")).toBeNull();
    expect(onCommit).not.toHaveBeenCalled();

    advance(BOMB_FUSE_MS - 1);
    expect(onCommit).not.toHaveBeenCalled();
    expect(screen.queryByText("KA-BOOM!")).toBeNull();

    advance(1);
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(stage()?.getAttribute("data-bomb-phase")).toBe("burst");
    expect(screen.getByText("KA-BOOM!")).toBeTruthy();
    expect(document.querySelector(".bomb-stage--shake")).not.toBeNull();
    expect(document.querySelectorAll("[data-bomb-particle]").length).toBeGreaterThan(0);

    advance(BOMB_BURST_MS - 1);
    expect(screen.getByText("KA-BOOM!")).toBeTruthy();
    expect(onFinish).not.toHaveBeenCalled();

    advance(1);
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("KA-BOOM!")).toBeNull();
    expect(stage()?.getAttribute("data-bomb-phase")).toBe("idle");

    advance(5000);
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it("shows FIZZLE for the whole 400ms fizzle without a shake or boom label", () => {
    const { onCommit, onFinish } = renderSequence(FIZZLE);

    advance(BOMB_FUSE_MS - 1);
    expect(screen.queryByText("FIZZLE")).toBeNull();

    advance(1);
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(screen.getByText("FIZZLE")).toBeTruthy();
    expect(screen.queryByText("KA-BOOM!")).toBeNull();
    expect(document.querySelector(".bomb-stage--shake")).toBeNull();

    advance(BOMB_BURST_MS - 1);
    expect(screen.getByText("FIZZLE")).toBeTruthy();
    expect(onFinish).not.toHaveBeenCalled();

    advance(1);
    expect(screen.queryByText("FIZZLE")).toBeNull();
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it("clears every timer on unmount so a cancelled fuse cannot commit late", () => {
    const { unmount, onCommit, onFinish } = renderSequence(HIT);

    advance(500);
    unmount();
    advance(5000);

    expect(onCommit).not.toHaveBeenCalled();
    expect(onFinish).not.toHaveBeenCalled();
  });
});

describe("BombSequence reduced motion", () => {
  it("commits after a static 250ms highlight without shake or particles", () => {
    const { onCommit } = renderSequence(HIT, { reducedMotion: true });

    expect(stage()?.getAttribute("data-motion")).toBe("reduced");
    expect(stage()?.getAttribute("data-bomb-phase")).toBe("fuse");

    advance(BOMB_REDUCED_FUSE_MS - 1);
    expect(onCommit).not.toHaveBeenCalled();
    expect(screen.queryByText("KA-BOOM!")).toBeNull();

    advance(1);
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(screen.getByText("KA-BOOM!")).toBeTruthy();
    expect(document.querySelector(".bomb-stage--shake")).toBeNull();
    expect(document.querySelector(".bomb-sequence__burst")).toBeNull();
    expect(document.querySelectorAll("[data-bomb-particle]")).toHaveLength(0);
  });

  it("keeps the visible FIZZLE label for the full burst", () => {
    const { onCommit } = renderSequence(FIZZLE, { reducedMotion: true });

    advance(BOMB_REDUCED_FUSE_MS);
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(screen.getByText("FIZZLE")).toBeTruthy();
    expect(document.querySelector(".bomb-stage--shake")).toBeNull();

    advance(BOMB_BURST_MS - 1);
    expect(screen.getByText("FIZZLE")).toBeTruthy();

    advance(1);
    expect(screen.queryByText("FIZZLE")).toBeNull();
  });
});

function sequenceRng(values: number[], fallback = 0.9): Rng {
  let index = 0;
  return () => {
    const value = values[index] ?? fallback;
    index += 1;
    return value;
  };
}

function square(index: number): HTMLButtonElement {
  return screen.getByRole("button", {
    name: new RegExp(`^Square ${index + 1},`),
  }) as HTMLButtonElement;
}

function boardGroup(): HTMLElement {
  return screen.getByRole("group", { name: "Game board" });
}

function renderMatch(rng: Rng) {
  const onQuit = vi.fn();
  const onMatchFinished = vi.fn();
  render(
    <MatchScreen
      aliasX="Alice"
      aliasO="Bob"
      onQuit={onQuit}
      onChangePlayers={vi.fn()}
      onMatchFinished={onMatchFinished}
      rng={rng}
    />,
  );
  return { onQuit, onMatchFinished };
}

describe("MatchScreen bomb sequence", () => {
  it("locks the board from roll through the burst, then accepts a placement", () => {
    renderMatch(sequenceRng([0, 0, 0.9]));

    // X's opening placement is bomb-free; the roll then fixes a hit on X's mark.
    fireEvent.click(square(0));
    expect(boardGroup().getAttribute("aria-disabled")).toBe("true");
    expect(stage()?.getAttribute("data-bomb-phase")).toBe("fuse");

    advance(BOMB_FUSE_MS - 1);
    expect(square(0).getAttribute("aria-label")).toBe("Square 1, X");
    fireEvent.click(square(1));
    expect(square(1).getAttribute("aria-label")).toBe("Square 2, empty");

    // The commit empties the marked cell exactly at the burst start, but the
    // board stays locked until the 400ms burst has finished.
    advance(1);
    expect(square(0).getAttribute("aria-label")).toBe("Square 1, empty");
    expect(screen.getByText("KA-BOOM!")).toBeTruthy();
    expect(boardGroup().getAttribute("aria-disabled")).toBe("true");

    fireEvent.click(square(1));
    expect(square(1).getAttribute("aria-label")).toBe("Square 2, empty");

    advance(BOMB_BURST_MS - 1);
    expect(boardGroup().getAttribute("aria-disabled")).toBe("true");

    advance(1);
    expect(boardGroup().getAttribute("aria-disabled")).toBeNull();

    fireEvent.click(square(1));
    expect(square(1).getAttribute("aria-label")).toBe("Square 2, O");
  });

  it("cancels the sequence on quit and never commits the pending bomb", () => {
    const { onQuit, onMatchFinished } = renderMatch(sequenceRng([0, 0, 0.9]));

    fireEvent.click(square(0));
    expect(stage()?.getAttribute("data-bomb-phase")).toBe("fuse");

    advance(400);
    fireEvent.click(screen.getByRole("button", { name: "Quit match" }));
    fireEvent.click(screen.getByRole("button", { name: "Quit" }));

    expect(onQuit).toHaveBeenCalledTimes(1);
    advance(5000);

    expect(onMatchFinished).not.toHaveBeenCalled();
    expect(screen.queryByText("KA-BOOM!")).toBeNull();
    expect(square(0).getAttribute("aria-label")).toBe("Square 1, X");
    expect(stage()?.getAttribute("data-bomb-phase")).toBe("idle");
  });
});
