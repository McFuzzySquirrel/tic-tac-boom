import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import App from "../App";
import {
  LEDGER_STORAGE_KEY,
  SETTINGS_STORAGE_KEY,
  createLedgerStore,
  type AliasSlots,
  type LedgerEntry,
  type LedgerStorage,
} from "../leaderboard/store";
import LeaderboardScreen from "./LeaderboardScreen";

class MemoryStorage implements LedgerStorage {
  readonly values = new Map<string, string>();
  failWrites = false;

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    if (this.failWrites) {
      throw new Error("QuotaExceededError");
    }
    this.values.set(key, value);
  }

  seed(key: string, value: string): void {
    this.values.set(key, value);
  }
}

function entry(overrides: Partial<LedgerEntry> & Pick<LedgerEntry, "name">): LedgerEntry {
  return {
    plays: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    blownUp: 0,
    bombsSurvived: 0,
    ...overrides,
  };
}

function seedLedger(
  storage: MemoryStorage,
  entries: LedgerEntry[],
  slots: AliasSlots = { X: "", O: "" },
): void {
  storage.seed(
    LEDGER_STORAGE_KEY,
    JSON.stringify({ schemaVersion: 1, aliases: entries, slots }),
  );
}

const alice = entry({
  name: "Alice",
  plays: 4,
  wins: 3,
  draws: 0,
  losses: 1,
  blownUp: 1,
  bombsSurvived: 3,
});
const bob = entry({
  name: "Bob",
  plays: 4,
  wins: 2,
  draws: 1,
  losses: 1,
  blownUp: 2,
  bombsSurvived: 2,
});
const carol = entry({
  name: "Carol",
  plays: 4,
  wins: 2,
  draws: 0,
  losses: 2,
  blownUp: 0,
  bombsSurvived: 4,
});

function renderScreen(entries: LedgerEntry[], slots?: AliasSlots) {
  const storage = new MemoryStorage();
  if (entries.length > 0 || slots !== undefined) {
    seedLedger(storage, entries, slots);
  }
  const store = createLedgerStore(storage);
  const onBack = vi.fn();
  const user = userEvent.setup();
  render(<LeaderboardScreen store={store} onBack={onBack} />);
  return { storage, store, onBack, user };
}

function value(row: HTMLElement, label: string): string {
  const cell = row.querySelector(`td[data-label="${label}"]`);
  return cell?.textContent?.trim() ?? "";
}

function dataRows(): HTMLElement[] {
  return screen.getAllByRole("row").slice(1);
}

function square(index: number): HTMLButtonElement {
  return screen.getByRole("button", {
    name: new RegExp(`^Square ${index + 1},`, "i"),
  }) as HTMLButtonElement;
}

/** X wins on squares 1, 5 and 9 while O answers on 2 and 4. */
async function playXWin(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  for (const index of [0, 1, 4, 2, 8]) {
    await user.click(square(index));
  }
}

describe("LeaderboardScreen ranked rows", () => {
  it("renders every counter and the formatted win rate in ranked order", () => {
    renderScreen([carol, alice, bob]);

    const rows = dataRows();
    expect(rows).toHaveLength(3);
    expect(rows.map((row) => value(row, "Alias"))).toEqual(["Alice", "Bob", "Carol"]);

    const first = rows[0];
    expect(first).toBeDefined();
    if (!first) {
      return;
    }
    expect(value(first, "Rank")).toContain("#1");
    expect(value(first, "Alias")).toBe("Alice");
    expect(value(first, "Plays")).toBe("4");
    expect(value(first, "Wins")).toBe("3");
    expect(value(first, "Draws")).toBe("0");
    expect(value(first, "Losses")).toBe("1");
    expect(value(first, "Blown up")).toBe("1");
    expect(value(first, "Bombs survived")).toBe("3");
    expect(value(first, "Win rate")).toBe("75.0%");

    const second = rows[1];
    expect(second).toBeDefined();
    if (second) {
      expect(value(second, "Rank")).toBe("#2");
      expect(value(second, "Win rate")).toBe("50.0%");
    }

    const third = rows[2];
    expect(third).toBeDefined();
    if (third) {
      expect(value(third, "Rank")).toBe("#3");
      expect(value(third, "Win rate")).toBe("50.0%");
    }

    // The leader is marked with a crown as well as the highlighted row.
    expect(within(first).getByRole("img", { name: "Leader" })).toBeTruthy();
    expect(within(rows[1] as HTMLElement).queryByRole("img", { name: "Leader" })).toBeNull();
  });

  it("shows a totals-free empty state with a working Back control", async () => {
    const { onBack, user } = renderScreen([]);

    expect(screen.getByText("No matches have been recorded yet.")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByText(/total/i)).toBeNull();
    expect((screen.getByRole("button", { name: "Reset leaderboard" }) as HTMLButtonElement).disabled)
      .toBe(true);

    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(onBack).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: "Back to game" }));
    expect(onBack).toHaveBeenCalledTimes(2);
  });
});

describe("LeaderboardScreen deletion", () => {
  it("requires a confirmation naming the alias and removes only that row", async () => {
    const slots = { X: "Alice", O: "Bob" };
    const { store, user } = renderScreen([alice, bob], slots);

    await user.click(screen.getByRole("button", { name: "Delete Alice" }));

    const dialog = screen.getByRole("dialog", { name: "Delete Alice?" });
    expect(within(dialog).getByText(/record for Alice/i)).toBeTruthy();
    expect(document.activeElement).toBe(within(dialog).getByRole("button", { name: "Cancel" }));

    await user.click(within(dialog).getByRole("button", { name: "Delete record" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete Alice" })).toBeNull();
    expect(screen.getByRole("button", { name: "Delete Bob" })).toBeTruthy();

    const loaded = store.load();
    expect(loaded.ledger.entries.map((current) => current.name)).toEqual(["Bob"]);
    expect(loaded.ledger.slots).toEqual(slots);
  });

  it("traps Tab inside the dialog and Escape cancels back to the trigger", async () => {
    const { user } = renderScreen([alice, bob]);

    const trigger = screen.getByRole("button", { name: "Delete Alice" });
    await user.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "Delete Alice?" });
    const cancel = within(dialog).getByRole("button", { name: "Cancel" });
    const confirm = within(dialog).getByRole("button", { name: "Delete record" });

    expect(document.activeElement).toBe(cancel);
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(confirm);
    await user.tab();
    expect(document.activeElement).toBe(cancel);

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(dataRows()).toHaveLength(2);
  });

  it("keeps the row and reports the store reason when a deletion cannot be saved", async () => {
    const storage = new MemoryStorage();
    seedLedger(storage, [alice, bob]);
    const store = createLedgerStore(storage);
    const user = userEvent.setup();
    render(<LeaderboardScreen store={store} onBack={vi.fn()} />);

    storage.failWrites = true;
    await user.click(screen.getByRole("button", { name: "Delete Alice" }));
    await user.click(screen.getByRole("button", { name: "Delete record" }));

    expect(screen.getByRole("alert").textContent).toMatch(/local storage rejected the write/i);
    expect(screen.getByRole("dialog", { name: "Delete Alice?" })).toBeTruthy();
    expect(dataRows()).toHaveLength(2);
  });

  it("changes nothing when deletion is cancelled and returns focus to the trigger", async () => {
    const { store, user } = renderScreen([alice, bob]);

    const trigger = screen.getByRole("button", { name: "Delete Bob" });
    await user.click(trigger);
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(dataRows().map((row) => value(row, "Alias"))).toEqual(["Alice", "Bob"]);
    expect(document.activeElement).toBe(trigger);
    expect(store.load().ledger.entries.map((current) => current.name)).toEqual(["Alice", "Bob"]);
  });
});

describe("LeaderboardScreen reset", () => {
  it("uses a separate confirmation and clears rows, both slots and no settings", async () => {
    const storage = new MemoryStorage();
    seedLedger(storage, [alice, bob], { X: "Alice", O: "Bob" });
    const settings = JSON.stringify({ muted: true });
    storage.seed(SETTINGS_STORAGE_KEY, settings);
    const store = createLedgerStore(storage);
    const user = userEvent.setup();
    render(<LeaderboardScreen store={store} onBack={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: "Reset leaderboard" }));

    const dialog = screen.getByRole("dialog", { name: "Reset leaderboard?" });
    const description = within(dialog).getByText(/every record and both remembered names/i);
    expect(description.textContent).toContain("mute setting is kept");
    expect(within(dialog).queryByText(/Delete Alice/)).toBeNull();
    expect(document.activeElement).toBe(within(dialog).getByRole("button", { name: "Cancel" }));

    await user.click(within(dialog).getByRole("button", { name: "Reset everything" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByText("No matches have been recorded yet.")).toBeTruthy();
    const loaded = store.load();
    expect(loaded.ledger.entries).toEqual([]);
    expect(loaded.ledger.slots).toEqual({ X: "", O: "" });
    expect(storage.getItem(SETTINGS_STORAGE_KEY)).toBe(settings);
  });
});

describe("Leaderboard reachability", () => {
  it("opens from the start and end screens but never during an unfinished match", async () => {
    const storage = new MemoryStorage();
    const store = createLedgerStore(storage);
    const user = userEvent.setup();
    render(<App store={store} rng={() => 0.9} />);

    // Start screen entry point.
    await user.click(screen.getByRole("button", { name: "Leaderboard" }));
    expect(screen.getByRole("heading", { level: 1, name: "Leaderboard" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("heading", { level: 1, name: "Tic Tac Boom" })).toBeTruthy();

    // An unfinished match offers no way to reach the leaderboard.
    await user.type(screen.getByLabelText("Player 1 (X)"), "Alice");
    await user.type(screen.getByLabelText("Player 2 (O)"), "Bob");
    await user.click(screen.getByRole("button", { name: "Start match" }));
    expect(screen.queryByRole("button", { name: "Leaderboard" })).toBeNull();
    expect(screen.queryByRole("link", { name: /leaderboard/i })).toBeNull();

    // The end screen exposes it beside Rematch.
    await playXWin(user);
    expect(screen.getByRole("heading", { level: 2, name: "Alice wins!" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Leaderboard" }));
    expect(screen.getByRole("heading", { level: 1, name: "Leaderboard" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Delete Alice" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Delete Bob" })).toBeTruthy();
  });

  it("returns to the start screen with cleared alias fields after a reset", async () => {
    const storage = new MemoryStorage();
    seedLedger(storage, [alice, bob], { X: "Alice", O: "Bob" });
    const store = createLedgerStore(storage);
    const user = userEvent.setup();
    render(<App store={store} />);

    await user.click(screen.getByRole("button", { name: "Leaderboard" }));
    await user.click(screen.getByRole("button", { name: "Reset leaderboard" }));
    await user.click(screen.getByRole("button", { name: "Reset everything" }));
    await user.click(screen.getByRole("button", { name: "Back" }));

    expect(screen.getByRole("heading", { level: 1, name: "Tic Tac Boom" })).toBeTruthy();
    expect((screen.getByLabelText("Player 1 (X)") as HTMLInputElement).value).toBe("");
    expect((screen.getByLabelText("Player 2 (O)") as HTMLInputElement).value).toBe("");
  });
});
