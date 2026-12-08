import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import MatchScreen from "./MatchScreen";

type User = ReturnType<typeof userEvent.setup>;
type MotionListener = (event: MediaQueryListEvent) => void;

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

/**
 * A controllable MediaQueryList. jsdom has no matchMedia, so each test that
 * cares about motion installs this stub and can dispatch a change event to
 * prove the preference is observed after mount.
 */
function installMotionPreference(initialMatches: boolean) {
  const listeners = new Set<MotionListener>();
  const query = {
    matches: initialMatches,
    media: REDUCED_QUERY,
    onchange: null,
    addEventListener: (type: string, listener: MotionListener) => {
      if (type === "change") {
        listeners.add(listener);
      }
    },
    removeEventListener: (type: string, listener: MotionListener) => {
      if (type === "change") {
        listeners.delete(listener);
      }
    },
    addListener: (listener: MotionListener) => {
      listeners.add(listener);
    },
    removeListener: (listener: MotionListener) => {
      listeners.delete(listener);
    },
    dispatchEvent: () => true,
  };

  window.matchMedia = ((requested: string) => {
    query.media = requested;
    return query as unknown as MediaQueryList;
  }) as typeof window.matchMedia;

  return {
    set(matches: boolean) {
      query.matches = matches;
      const event = { matches, media: REDUCED_QUERY } as unknown as MediaQueryListEvent;
      act(() => {
        for (const listener of [...listeners]) {
          listener(event);
        }
      });
    },
  };
}

afterEach(() => {
  Reflect.deleteProperty(window, "matchMedia");
});

function renderMatch() {
  const user = userEvent.setup();
  render(
    <MatchScreen
      aliasX="Alice"
      aliasO="Bob"
      onQuit={vi.fn()}
      onChangePlayers={vi.fn()}
      rng={() => 0.9}
    />,
  );
  return { user };
}

function square(index: number): HTMLButtonElement {
  return screen.getByRole("button", {
    name: new RegExp(`^Square ${index + 1},`),
  }) as HTMLButtonElement;
}

function boardGroup(): HTMLElement {
  return screen.getByRole("group", { name: "Game board" });
}

function winningCells(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>(".board__square--win"));
}

/** X takes the top row with no bombs: 0, O 3, X 1, O 4, X 2. */
async function playTopRowWin(user: User): Promise<void> {
  for (const index of [0, 3, 1, 4, 2]) {
    await user.click(square(index));
  }
}

describe("placement motion", () => {
  it("applies the squash class and clears it on animationend", async () => {
    installMotionPreference(false);
    const { user } = renderMatch();

    await user.click(square(0));

    expect(square(0).classList.contains("board__square--placing")).toBe(true);
    expect(boardGroup().getAttribute("data-motion")).toBe("full");

    fireEvent.animationEnd(square(0), { animationName: "board-place" });

    expect(square(0).classList.contains("board__square--placing")).toBe(false);
    expect(square(0).getAttribute("aria-label")).toBe("Square 1, X");
  });

  it("does not replay the squash on an occupied square", async () => {
    installMotionPreference(false);
    const { user } = renderMatch();

    await user.click(square(0));
    fireEvent.animationEnd(square(0), { animationName: "board-place" });
    await user.click(square(0));

    expect(square(0).classList.contains("board__square--placing")).toBe(false);
  });
});

describe("win motion", () => {
  it("highlights exactly the winning line and shows the winner banner", async () => {
    installMotionPreference(false);
    const { user } = renderMatch();

    await playTopRowWin(user);

    expect(screen.getByRole("heading", { name: "Alice wins!" })).toBeTruthy();
    const cells = winningCells();
    expect(cells).toHaveLength(3);
    expect(cells.map((cell) => cell.getAttribute("data-square"))).toEqual(["0", "1", "2"]);
    expect(cells.map((cell) => cell.getAttribute("data-win-order"))).toEqual(["0", "1", "2"]);
    expect(document.querySelector(".result--celebrating")).not.toBeNull();
  });

  it("keeps the line highlighted after the celebration class is cleaned up", async () => {
    installMotionPreference(false);
    const { user } = renderMatch();

    await playTopRowWin(user);

    const result = document.querySelector<HTMLElement>(".result--celebrating");
    expect(result).not.toBeNull();
    if (result === null) {
      throw new Error("Expected a celebrating result.");
    }

    fireEvent.animationEnd(result, { animationName: "result-celebrate" });

    expect(document.querySelector(".result--celebrating")).toBeNull();
    expect(winningCells()).toHaveLength(3);
    expect(screen.getByRole("heading", { name: "Alice wins!" })).toBeTruthy();
  });

  it("clears placement, win and celebration classes on rematch", async () => {
    installMotionPreference(false);
    const { user } = renderMatch();

    await playTopRowWin(user);
    expect(winningCells()).toHaveLength(3);
    expect(document.querySelector(".result--celebrating")).not.toBeNull();

    await user.click(screen.getByRole("button", { name: "Rematch" }));

    expect(document.querySelectorAll(".board__square--placing")).toHaveLength(0);
    expect(winningCells()).toHaveLength(0);
    expect(document.querySelector(".result--celebrating")).toBeNull();
    expect(document.querySelector(".result")).toBeNull();
    expect(square(0).getAttribute("aria-label")).toBe("Square 1, empty");
  });
});

describe("reduced motion", () => {
  it("exposes reduced motion and keeps the winning information static", async () => {
    installMotionPreference(true);
    const { user } = renderMatch();

    expect(boardGroup().getAttribute("data-motion")).toBe("reduced");

    await user.click(square(0));
    expect(document.querySelectorAll(".board__square--placing")).toHaveLength(0);

    for (const index of [3, 1, 4, 2]) {
      await user.click(square(index));
    }

    expect(screen.getByRole("heading", { name: "Alice wins!" })).toBeTruthy();
    expect(winningCells()).toHaveLength(3);
    expect(document.querySelector(".result--celebrating")).toBeNull();
    expect(document.querySelector(".board--shake")).toBeNull();
    expect(document.querySelector("[data-motion='full']")).toBeNull();
  });

  it("observes a preference change without a page reload", () => {
    const motion = installMotionPreference(false);
    renderMatch();

    expect(boardGroup().getAttribute("data-motion")).toBe("full");

    motion.set(true);
    expect(boardGroup().getAttribute("data-motion")).toBe("reduced");

    motion.set(false);
    expect(boardGroup().getAttribute("data-motion")).toBe("full");
  });
});

function keyframeBodies(source: string): string[] {
  const bodies: string[] = [];
  const opener = /@keyframes\s+[\w-]+\s*\{/g;
  let match = opener.exec(source);

  while (match !== null) {
    let depth = 1;
    let index = opener.lastIndex;
    const start = index;

    while (index < source.length && depth > 0) {
      const character = source[index];
      if (character === "{") {
        depth += 1;
      } else if (character === "}") {
        depth -= 1;
      }
      index += 1;
    }

    bodies.push(source.slice(start, index - 1));
    opener.lastIndex = index;
    match = opener.exec(source);
  }

  return bodies;
}

describe("motion stylesheet", () => {
  const css = readFileSync(resolve(process.cwd(), "src/styles/motion.css"), "utf8").replace(
    /\/\*[\s\S]*?\*\//g,
    "",
  );

  it("uses the agreed placement and celebration durations", () => {
    expect(css).toMatch(/board-place\s+200ms/);
    expect(css).toMatch(/result-celebrate\s+600ms/);
    expect(css).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  });

  it("animates only transform, opacity and filter", () => {
    const bodies = keyframeBodies(css);
    expect(bodies.length).toBeGreaterThan(0);

    const allowed = new Set(["transform", "opacity", "filter"]);
    for (const body of bodies) {
      for (const declaration of body.matchAll(/([a-z-]+)\s*:/g)) {
        expect(allowed.has(declaration[1] ?? "")).toBe(true);
      }
    }
  });
});
