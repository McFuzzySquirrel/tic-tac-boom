import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { MatchResult } from "../game/match";
import type { Rng } from "../game/rng";
import type { SoloMatchOptions } from "./StartScreen";
import MatchScreen, { DEFAULT_BOMB_LOCK_MS } from "./MatchScreen";

function sequenceRng(values: number[], fallback = 0.9): Rng {
  let index = 0;
  return () => {
    const value = values[index] ?? fallback;
    index += 1;
    return value;
  };
}

const noBomb: Rng = () => 0.9;

interface RenderOptions {
  rng?: Rng;
  bombLockMs?: number;
  solo?: SoloMatchOptions;
  computerDelayMs?: number;
  onMatchFinished?: (result: MatchResult) => void;
}

function renderMatch(options: RenderOptions = {}) {
  const onQuit = vi.fn();
  const onChangePlayers = vi.fn();
  const onMatchFinished = vi.fn();
  const user = userEvent.setup();
  render(
    <MatchScreen
      aliasX="Alice"
      aliasO="Bob"
      solo={options.solo}
      onQuit={onQuit}
      onChangePlayers={onChangePlayers}
      onMatchFinished={options.onMatchFinished ?? onMatchFinished}
      rng={options.rng ?? noBomb}
      bombLockMs={options.bombLockMs ?? DEFAULT_BOMB_LOCK_MS}
      computerDelayMs={options.computerDelayMs}
    />,
  );
  return { onQuit, onChangePlayers, onMatchFinished, user };
}

function square(index: number): HTMLButtonElement {
  return screen.getByRole("button", {
    name: new RegExp(`^Square ${index + 1},`, "i"),
  }) as HTMLButtonElement;
}

function statusText(): string {
  return screen.getByRole("status").textContent ?? "";
}

function boardGroup(): HTMLElement {
  return screen.getByRole("group", { name: "Game board" });
}

describe("MatchScreen keyboard board", () => {
  it("moves roving focus without wrapping and places with Enter or Space", async () => {
    const { user } = renderMatch();

    // The board is focused on entry and is a single tab stop.
    expect(document.activeElement).toBe(square(0));
    expect(document.querySelectorAll(".board__square[tabindex='0']")).toHaveLength(1);

    // Arrow keys stop at edges instead of wrapping.
    await user.keyboard("{ArrowLeft}");
    expect(document.activeElement).toBe(square(0));
    await user.keyboard("{ArrowUp}");
    expect(document.activeElement).toBe(square(0));

    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(square(3));
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(square(4));
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(square(5));
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(square(5));

    await user.keyboard("{ArrowUp}");
    expect(document.activeElement).toBe(square(2));

    // Enter places X on the focused empty square and focus returns to the board.
    await user.keyboard("{Enter}");
    expect(square(2).getAttribute("aria-label")).toBe("Square 3, X");
    expect(square(2).getAttribute("aria-disabled")).toBe("true");
    expect(document.activeElement).toBe(square(2));
    expect(statusText()).toContain("Bob");
    expect(statusText()).toContain("(O)");

    // Arrow keys still do not wrap from the right edge.
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(square(2));

    // Space places O on the next empty square.
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(square(5));
    await user.keyboard(" ");
    expect(square(5).getAttribute("aria-label")).toBe("Square 6, O");
    expect(statusText()).toContain("Alice");
    expect(statusText()).toContain("(X)");

    // An occupied square ignores both keys.
    await user.keyboard("{ArrowUp}");
    expect(document.activeElement).toBe(square(2));
    await user.keyboard("{Enter}");
    await user.keyboard(" ");
    expect(square(2).getAttribute("aria-label")).toBe("Square 3, X");
    expect(statusText()).toContain("Alice");

    // Tab leaves the board because only one square is tabbable.
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Quit match" }));
  });

  it("ignores pointer placement on an occupied square", async () => {
    const { user } = renderMatch();

    await user.click(square(0));
    expect(square(0).getAttribute("aria-label")).toBe("Square 1, X");
    expect(statusText()).toContain("Bob");

    await user.click(square(0));
    expect(square(0).getAttribute("aria-label")).toBe("Square 1, X");
    expect(statusText()).toContain("Bob");
    expect(screen.queryByRole("button", { name: "Square 1, O" })).toBeNull();
  });
});

describe("MatchScreen live region", () => {
  it("announces the active alias and mark and changes them after a placement", async () => {
    const { user } = renderMatch();

    expect(screen.getByRole("status").getAttribute("aria-live")).toBe("polite");
    expect(statusText()).toContain("Alice");
    expect(statusText()).toContain("(X)");

    await user.click(square(0));

    expect(statusText()).toContain("Bob");
    expect(statusText()).toContain("(O)");
    expect(statusText()).not.toContain("Alice");
  });
});

describe("MatchScreen pending bomb", () => {
  it("locks pointer and keyboard placement until the bomb resolves", async () => {
    const { user } = renderMatch({ rng: sequenceRng([0, 0, 0.9]), bombLockMs: 250 });

    // X's opening placement is bomb-free; the roll then hits X's mark.
    await user.click(square(0));
    expect(statusText()).toMatch(/bomb incoming on square 1/i);
    expect(boardGroup().getAttribute("aria-disabled")).toBe("true");
    expect(square(0).getAttribute("aria-disabled")).toBe("true");

    // Neither pointer nor keyboard can place while the bomb is pending.
    await user.click(square(1));
    expect(square(1).getAttribute("aria-label")).toBe("Square 2, empty");
    square(1).focus();
    await user.keyboard("{Enter}");
    await user.keyboard(" ");
    expect(square(1).getAttribute("aria-label")).toBe("Square 2, empty");
    expect(statusText()).toMatch(/board is locked/i);

    await waitFor(
      () => expect(square(0).getAttribute("aria-label")).toBe("Square 1, empty"),
      { timeout: 2000 },
    );

    // The engine commits at the burst start; input unlocks only after the
    // 400ms burst has finished.
    await waitFor(
      () => expect(boardGroup().getAttribute("aria-disabled")).toBeNull(),
      { timeout: 2000 },
    );
    expect(statusText()).toMatch(/bomb hit Alice's mark on square 1/i);

    // The same player can now place.
    await user.click(square(1));
    expect(square(1).getAttribute("aria-label")).toBe("Square 2, O");
    expect(statusText()).toContain("Alice");
  });
});

describe("MatchScreen end screen", () => {
  it("names the winner, counts a detonation, offers rematch with X first", async () => {
    const { user, onMatchFinished } = renderMatch({
      rng: sequenceRng([0, 0, 0.9, 0.9, 0.9, 0.9, 0.9]),
      bombLockMs: 250,
    });

    await user.click(square(0));
    await waitFor(
      () => expect(square(0).getAttribute("aria-label")).toBe("Square 1, empty"),
      { timeout: 2000 },
    );
    await waitFor(
      () => expect(boardGroup().getAttribute("aria-disabled")).toBeNull(),
      { timeout: 2000 },
    );

    await user.click(square(3)); // O
    await user.click(square(1)); // X
    await user.click(square(7)); // O
    await user.click(square(2)); // X
    await user.click(square(8)); // O
    await user.click(square(0)); // X completes the top row

    const heading = screen.getByRole("heading", { name: "Alice wins!" });
    expect(heading).toBeTruthy();
    expect(document.activeElement).toBe(heading);
    expect(screen.getByText("Detonations: 1")).toBeTruthy();
    expect(onMatchFinished).toHaveBeenCalledTimes(1);
    const result = onMatchFinished.mock.calls[0]?.[0];
    expect(result?.outcome).toBe("X");
    expect(result?.detonations).toHaveLength(1);
    expect(result?.aliasX).toBe("Alice");
    expect(result?.aliasO).toBe("Bob");

    await user.click(screen.getByRole("button", { name: "Rematch" }));

    expect(screen.queryByRole("heading", { name: "Alice wins!" })).toBeNull();
    expect(statusText()).toContain("Alice");
    expect(statusText()).toContain("(X)");
    expect(square(0).getAttribute("aria-label")).toBe("Square 1, empty");
    expect(square(1).getAttribute("aria-label")).toBe("Square 2, empty");
    expect(onMatchFinished).toHaveBeenCalledTimes(1);

    // Rematch starts a fresh board with X, not O.
    await user.click(square(0));
    expect(square(0).getAttribute("aria-label")).toBe("Square 1, X");
    expect(statusText()).toContain("Bob");
  });
});

describe("MatchScreen computer opponent", () => {
  it("takes a legal turn after the human and locks the board while thinking", async () => {
    const { user } = renderMatch({
      solo: { humanMark: "X" },
      computerDelayMs: 100,
    });

    await user.click(square(0));
    expect(statusText()).toContain("Computer (O) is thinking.");
    expect(boardGroup().getAttribute("aria-disabled")).toBe("true");

    await user.click(square(1));
    expect(square(1).getAttribute("aria-label")).toBe("Square 2, empty");

    await waitFor(() => {
      expect(screen.getAllByRole("button", { name: /, O$/ })).toHaveLength(1);
    });
    expect(statusText()).toContain("Alice (X), your turn.");
  });

  it("lets the computer make the opening move when the human chooses O", async () => {
    renderMatch({
      solo: { humanMark: "O" },
      computerDelayMs: 0,
    });

    expect(statusText()).toContain("Computer (X) is thinking.");
    await waitFor(() => {
      expect(screen.getAllByRole("button", { name: /, X$/ })).toHaveLength(1);
    });
    expect(statusText()).toContain("Bob (O), your turn.");
  });

  it("waits for the bomb burst to finish before the computer places", async () => {
    const { user } = renderMatch({
      solo: { humanMark: "X" },
      rng: sequenceRng([0, 0.5]),
      bombLockMs: 10,
      computerDelayMs: 0,
    });

    await user.click(square(4));
    expect(statusText()).toMatch(/bomb incoming on square 5/i);
    await waitFor(() => expect(statusText()).toMatch(/please wait for the burst to settle/i));
    expect(screen.queryAllByRole("button", { name: /, O$/ })).toHaveLength(0);

    await waitFor(() => {
      expect(screen.getAllByRole("button", { name: /, O$/ })).toHaveLength(1);
    });
  });

  it("cancels a scheduled computer move when the match is quit", async () => {
    vi.useFakeTimers();
    try {
      const { onQuit } = renderMatch({
        solo: { humanMark: "X" },
        computerDelayMs: 100,
      });

      fireEvent.click(square(0));
      expect(statusText()).toContain("Computer (O) is thinking.");
      fireEvent.click(screen.getByRole("button", { name: "Quit match" }));
      fireEvent.click(screen.getByRole("button", { name: /^Quit$/ }));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(100);
      });

      expect(onQuit).toHaveBeenCalledTimes(1);
      expect(screen.queryAllByRole("button", { name: /, O$/ })).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("MatchScreen draw", () => {
  it("declares a draw and offers change players", async () => {
    const { user, onChangePlayers, onMatchFinished } = renderMatch();
    const drawOrder = [0, 4, 8, 2, 6, 3, 5, 7, 1];

    for (const index of drawOrder) {
      await user.click(square(index));
    }

    expect(screen.getByRole("heading", { name: "It's a draw!" })).toBeTruthy();
    expect(screen.getByText("Detonations: 0")).toBeTruthy();
    expect(onMatchFinished).toHaveBeenCalledTimes(1);
    expect(onMatchFinished.mock.calls[0]?.[0]?.outcome).toBe("draw");

    await user.click(screen.getByRole("button", { name: "Change players" }));
    expect(onChangePlayers).toHaveBeenCalledTimes(1);
  });
});

describe("MatchScreen quit dialog", () => {
  const user = userEvent.setup();

  function openDialog() {
    const trigger = screen.getByRole("button", { name: "Quit match" });
    return { trigger };
  }

  it("shows the discard confirmation and returns focus on Keep playing", async () => {
    renderMatch();
    const { trigger } = openDialog();

    await user.click(trigger);

    const dialog = screen.getByRole("dialog", { name: "Quit this match?" });
    expect(dialog).toBeTruthy();
    expect(screen.getByText("It won't be recorded.")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Keep playing" }));

    // Focus stays inside the dialog: tab wraps from the last button to the first.
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Quit" }));
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Keep playing" }));
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Quit" }));

    await user.click(screen.getByRole("button", { name: "Keep playing" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("cancels on Escape and on a backdrop press", async () => {
    renderMatch();
    const { trigger } = openDialog();

    await user.click(trigger);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);

    await user.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "Quit this match?" });
    const backdrop = dialog.parentElement;
    expect(backdrop).not.toBeNull();
    await user.click(backdrop as HTMLElement);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("discards the match when Quit is confirmed", async () => {
    const { onQuit } = renderMatch();
    const { trigger } = openDialog();

    await user.click(trigger);
    await user.click(screen.getByRole("button", { name: "Quit" }));

    expect(onQuit).toHaveBeenCalledTimes(1);
  });
});
