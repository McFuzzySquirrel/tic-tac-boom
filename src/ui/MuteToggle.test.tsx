import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { AudioEngine } from "../audio/audio";
import type { Rng } from "../game/rng";
import { SETTINGS_STORAGE_KEY } from "../leaderboard/store";
import { BOMB_BURST_MS, BOMB_FUSE_MS } from "./BombSequence";
import MatchScreen from "./MatchScreen";
import MuteToggle from "./MuteToggle";

function createFakeEngine() {
  return {
    unlock: vi.fn(),
    play: vi.fn(),
    stop: vi.fn(),
    setMuted: vi.fn(),
    isMuted: vi.fn(() => false),
    dispose: vi.fn(),
  };
}

type FakeEngine = ReturnType<typeof createFakeEngine>;

function sequenceRng(values: number[], fallback = 0.9): Rng {
  let index = 0;
  return () => {
    const value = values[index] ?? fallback;
    index += 1;
    return value;
  };
}

function renderMatch(engine: FakeEngine, rng: Rng = () => 0.9) {
  const onQuit = vi.fn();
  const onChangePlayers = vi.fn();
  const view = render(
    <MatchScreen
      aliasX="Alice"
      aliasO="Bob"
      onQuit={onQuit}
      onChangePlayers={onChangePlayers}
      rng={rng}
      audioEngine={engine as unknown as AudioEngine}
    />,
  );
  return { ...view, onQuit, onChangePlayers };
}

function square(index: number): HTMLButtonElement {
  return screen.getByRole("button", {
    name: new RegExp(`^Square ${index + 1},`),
  }) as HTMLButtonElement;
}

function playedCues(engine: FakeEngine): string[] {
  return engine.play.mock.calls.map((call) => String(call[0]));
}

beforeEach(() => {
  window.localStorage.clear();
});

describe("MuteToggle", () => {
  it("is an unpressed mute button by default and flips to unmute when pressed", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    render(<MuteToggle muted={false} onToggle={onToggle} />);

    const button = screen.getByRole("button", { name: "Mute sound" });
    expect(button.getAttribute("aria-pressed")).toBe("false");
    expect(button.getAttribute("data-muted")).toBe("false");

    await user.click(button);
    expect(onToggle).toHaveBeenCalledWith(true);
  });

  it("shows an accessible pressed state and an unmute name while muted", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    render(<MuteToggle muted onToggle={onToggle} />);

    const button = screen.getByRole("button", { name: "Unmute sound" });
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(button.getAttribute("data-muted")).toBe("true");

    await user.click(button);
    expect(onToggle).toHaveBeenCalledWith(false);
  });
});

describe("MatchScreen mute control", () => {
  it("sits beside Quit match, defaults to unmuted and persists the choice", async () => {
    const user = userEvent.setup();
    const engine = createFakeEngine();
    const view = renderMatch(engine);

    const quit = screen.getByRole("button", { name: "Quit match" });
    const toggle = screen.getByRole("button", { name: "Mute sound" });
    expect(quit.nextElementSibling).toBe(toggle);
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    expect(window.localStorage.getItem(SETTINGS_STORAGE_KEY)).toBeNull();
    // Mount applies the default to the engine, but nothing unlocks audio.
    expect(engine.setMuted).toHaveBeenCalledWith(false);
    expect(engine.unlock).not.toHaveBeenCalled();

    await user.click(toggle);

    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Unmute sound" })).toBe(toggle);
    expect(engine.setMuted).toHaveBeenLastCalledWith(true);
    expect(JSON.parse(window.localStorage.getItem(SETTINGS_STORAGE_KEY) ?? "{}")).toEqual({
      muted: true,
    });

    // A reload mounts a new match against the same settings key.
    view.unmount();
    const reloadedEngine = createFakeEngine();
    renderMatch(reloadedEngine);

    const persisted = screen.getByRole("button", { name: "Unmute sound" });
    expect(persisted.getAttribute("aria-pressed")).toBe("true");
    expect(reloadedEngine.setMuted).toHaveBeenCalledWith(true);

    await user.click(persisted);
    expect(persisted.getAttribute("aria-pressed")).toBe("false");
    expect(JSON.parse(window.localStorage.getItem(SETTINGS_STORAGE_KEY) ?? "{}")).toEqual({
      muted: false,
    });
  });
});

describe("MatchScreen audio wiring", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it("plays placement once, then fuse once and boom once per event", () => {
    const engine = createFakeEngine();
    renderMatch(engine, sequenceRng([0, 0, 0.9]));

    fireEvent.click(square(0));

    expect(playedCues(engine)).toEqual(["placement", "fuse"]);
    expect(engine.unlock).toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(BOMB_FUSE_MS - 1);
    });
    expect(playedCues(engine)).toEqual(["placement", "fuse"]);

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(playedCues(engine)).toEqual(["placement", "fuse", "boom"]);
    expect(engine.stop).toHaveBeenCalledWith("fuse");

    act(() => {
      vi.advanceTimersByTime(BOMB_BURST_MS);
    });
    expect(playedCues(engine)).toEqual(["placement", "fuse", "boom"]);
  });

  it("mutes immediately during the fuse and suppresses the persisted setting later", () => {
    const engine = createFakeEngine();
    renderMatch(engine, sequenceRng([0, 0, 0.9]));

    fireEvent.click(square(0));
    expect(playedCues(engine)).toContain("fuse");

    fireEvent.click(screen.getByRole("button", { name: "Mute sound" }));

    expect(engine.setMuted).toHaveBeenLastCalledWith(true);
    expect(JSON.parse(window.localStorage.getItem(SETTINGS_STORAGE_KEY) ?? "{}")).toEqual({
      muted: true,
    });

    // The sequence still commits on its timer; the cue gate, not the rules,
    // is what mute changes.
    act(() => {
      vi.advanceTimersByTime(BOMB_FUSE_MS);
    });
    expect(square(0).getAttribute("aria-label")).toBe("Square 1, empty");
  });

  it("plays a fizzle cue when the engine's fixed outcome is a fizzle", () => {
    const engine = createFakeEngine();
    renderMatch(engine, sequenceRng([0, 0.9, 0.9]));

    fireEvent.click(square(0));
    act(() => {
      vi.advanceTimersByTime(BOMB_FUSE_MS);
    });

    expect(playedCues(engine)).toEqual(["placement", "fuse", "fizzle"]);
  });

  it("plays the win fanfare exactly once per finished match", () => {
    const engine = createFakeEngine();
    renderMatch(engine);

    for (const index of [0, 3, 1, 4, 2]) {
      fireEvent.click(square(index));
    }

    expect(screen.getByRole("heading", { name: "Alice wins!" })).toBeTruthy();
    expect(playedCues(engine).filter((cue) => cue === "placement")).toHaveLength(5);
    expect(playedCues(engine).filter((cue) => cue === "fanfare")).toHaveLength(1);
  });
});
