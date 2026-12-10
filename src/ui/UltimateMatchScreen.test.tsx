import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { AudioEngine } from "../audio/audio";
import type { MatchResult } from "../game/match";
import type { Rng } from "../game/rng";
import UltimateMatchScreen from "./UltimateMatchScreen";

const noBomb: Rng = () => 0.9;

function sequenceRng(values: number[]): Rng {
  let index = 0;
  return () => {
    const value = values[index] ?? 0.9;
    index += 1;
    return value;
  };
}

function mockAudioEngine(): AudioEngine {
  return {
    unlock: vi.fn(),
    play: vi.fn(),
    stop: vi.fn(),
    setMuted: vi.fn(),
    isMuted: () => false,
    dispose: vi.fn(),
  };
}

function renderUltimate(options: {
  rng?: Rng;
  bombLockMs?: number;
  onMatchFinished?: (result: MatchResult) => void;
  user?: ReturnType<typeof userEvent.setup>;
} = {}) {
  const user = options.user ?? userEvent.setup();
  const onQuit = vi.fn();
  const onChangePlayers = vi.fn();
  const onMatchFinished = options.onMatchFinished ?? vi.fn();
  render(
    <UltimateMatchScreen
      aliasX="Alice"
      aliasO="Bob"
      onQuit={onQuit}
      onChangePlayers={onChangePlayers}
      onMatchFinished={onMatchFinished}
      rng={options.rng ?? noBomb}
      audioEngine={mockAudioEngine()}
      bombLockMs={options.bombLockMs}
    />,
  );
  return { user, onQuit, onChangePlayers, onMatchFinished };
}

function miniBoardChoice(number: number): HTMLButtonElement {
  return screen.getByRole("button", {
    name: `Mini-board ${number}, open`,
  }) as HTMLButtonElement;
}

describe("UltimateMatchScreen", () => {
  it("keeps both players on the chosen mini-board until it is claimed", async () => {
    const { user } = renderUltimate();

    await user.click(miniBoardChoice(1));
    await user.click(screen.getByRole("button", { name: "Square 3, empty" }));

    expect(screen.getByRole("group", { name: "Mini-board 1 placement board" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Square 3, X" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Square 4, empty" }));
    await user.click(screen.getByRole("button", { name: "Square 2, empty" }));
    await user.click(screen.getByRole("button", { name: "Square 5, empty" }));
    await user.click(screen.getByRole("button", { name: "Square 1, empty" }));

    expect(screen.getByRole("button", { name: "Mini-board 1, claimed by X" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("Bob (O), choose an open mini-board");
    await user.click(miniBoardChoice(2));
    expect(screen.getByRole("group", { name: "Mini-board 2 placement board" })).toBeTruthy();
  });

  it("locks only the selected board through the local bomb sequence", async () => {
    const { user } = renderUltimate({
      rng: sequenceRng([0, 0.4]),
      bombLockMs: 100,
    });

    await user.click(miniBoardChoice(1));
    await user.click(screen.getByRole("button", { name: "Square 3, empty" }));

    expect(screen.getByRole("status").textContent).toMatch(
      /bomb incoming on mini-board 1, square 4/i,
    );
    const focusedBoard = screen.getByRole("group", {
      name: "Mini-board 1 placement board",
    });
    expect(focusedBoard.getAttribute("aria-disabled")).toBe("true");

    await waitFor(
      () =>
        expect(screen.getByRole("status").textContent).toMatch(
          /bomb fizzled on mini-board 1, square 4/i,
        ),
      { timeout: 2000 },
    );
    await waitFor(() => expect(focusedBoard.getAttribute("aria-disabled")).toBeNull(), {
      timeout: 2000,
    });
    expect(screen.getByRole("button", { name: "Mini-board 1, open" }).textContent).toContain("X");
  });
});
