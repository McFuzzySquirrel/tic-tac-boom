import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { serializeLeaderboardFile } from "../leaderboard/io";
import {
  LEDGER_STORAGE_KEY,
  createLedgerStore,
  type LedgerEntry,
  type LedgerStorage,
} from "../leaderboard/store";
import LeaderboardScreen from "./LeaderboardScreen";

class MemoryStorage implements LedgerStorage {
  readonly values = new Map<string, string>();
  writes = 0;
  failWrites = false;

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    if (this.failWrites) {
      throw new Error("QuotaExceededError");
    }
    this.writes += 1;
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
  plays: 2,
  wins: 1,
  draws: 1,
  losses: 0,
  blownUp: 0,
  bombsSurvived: 2,
});
const zoe = entry({
  name: "Zoe",
  plays: 3,
  wins: 2,
  draws: 0,
  losses: 1,
  blownUp: 1,
  bombsSurvived: 2,
});
const yuri = entry({
  name: "Yuri",
  plays: 1,
  wins: 0,
  draws: 1,
  losses: 0,
  blownUp: 0,
  bombsSurvived: 1,
});

function seedLedger(storage: MemoryStorage, entries: LedgerEntry[]): void {
  storage.seed(
    LEDGER_STORAGE_KEY,
    JSON.stringify({
      schemaVersion: 1,
      aliases: entries,
      slots: { X: "Alice", O: "Bob" },
    }),
  );
}

function boardFile(entries: LedgerEntry[]): File {
  return new File([serializeLeaderboardFile(entries, new Date("2026-12-09T12:00:00Z"))], "board.json", {
    type: "application/json",
  });
}

function rawFile(contents: string, name = "board.json"): File {
  return new File([contents], name, { type: "application/json" });
}

function renderScreen(entries: LedgerEntry[] = [alice, bob]) {
  const storage = new MemoryStorage();
  seedLedger(storage, entries);
  const store = createLedgerStore(storage);
  const user = userEvent.setup();
  render(<LeaderboardScreen store={store} onBack={vi.fn()} />);
  return { storage, store, user };
}

function dataRows(): HTMLElement[] {
  return screen.getAllByRole("row").slice(1);
}

function aliasCells(): string[] {
  return dataRows().map(
    (row) => row.querySelector('td[data-label="Alias"]')?.textContent?.trim() ?? "",
  );
}

async function openImport(user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
  await user.click(screen.getByRole("button", { name: "Import" }));
  return screen.getByRole("dialog", { name: "Import leaderboard" });
}

describe("ImportDialog preview", () => {
  it("shows the alias count and summed plays without writing until confirmed", async () => {
    const { storage, store, user } = renderScreen();
    const dialog = await openImport(user);

    await user.upload(
      within(dialog).getByLabelText("Leaderboard file"),
      boardFile([zoe, yuri]),
    );

    expect(
      await within(dialog).findByText(
        "Replace the current board with 2 aliases and 4 recorded plays?",
      ),
    ).toBeTruthy();
    expect(storage.writes).toBe(0);
    expect(aliasCells()).toEqual(["Alice", "Bob"]);

    await user.click(within(dialog).getByRole("button", { name: "Replace board" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(storage.writes).toBe(1);
    expect(aliasCells()).toEqual(["Zoe", "Yuri"]);
    expect(store.load().ledger.entries).toEqual([zoe, yuri]);
    expect(store.load().ledger.slots).toEqual({ X: "Alice", O: "Bob" });
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Import" }));
  });

  it("reports an empty file as zero aliases and zero plays, then shows the empty state", async () => {
    const { storage, user } = renderScreen();
    const dialog = await openImport(user);

    await user.upload(
      within(dialog).getByLabelText("Leaderboard file"),
      boardFile([]),
    );

    expect(
      await within(dialog).findByText(
        "Replace the current board with 0 aliases and 0 recorded plays?",
      ),
    ).toBeTruthy();

    await user.click(within(dialog).getByRole("button", { name: "Replace board" }));

    expect(storage.writes).toBe(1);
    expect(screen.getByText("No matches have been recorded yet.")).toBeTruthy();
  });
});

describe("ImportDialog confirmation", () => {
  it("cancelling performs no write, keeps the board and returns focus to Import", async () => {
    const { storage, user } = renderScreen();
    const trigger = screen.getByRole("button", { name: "Import" });
    const dialog = await openImport(user);

    await user.upload(
      within(dialog).getByLabelText("Leaderboard file"),
      boardFile([zoe]),
    );
    await within(dialog).findByText(/1 aliases and 3 recorded plays/);

    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(storage.writes).toBe(0);
    expect(aliasCells()).toEqual(["Alice", "Bob"]);
    expect(document.activeElement).toBe(trigger);
  });

  it("Escape cancels the dialog and restores focus to Import", async () => {
    const { storage, user } = renderScreen();
    const trigger = screen.getByRole("button", { name: "Import" });
    await openImport(user);

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(storage.writes).toBe(0);
    expect(document.activeElement).toBe(trigger);
  });

  it("keeps the dialog open and reports a store failure without changing rows", async () => {
    const { storage, user } = renderScreen();
    const dialog = await openImport(user);

    await user.upload(
      within(dialog).getByLabelText("Leaderboard file"),
      boardFile([zoe]),
    );
    await within(dialog).findByText(/1 aliases and 3 recorded plays/);

    storage.failWrites = true;
    await user.click(within(dialog).getByRole("button", { name: "Replace board" }));

    expect(within(dialog).getByRole("alert").textContent).toMatch(
      /local storage rejected the write/i,
    );
    expect(screen.getByRole("dialog", { name: "Import leaderboard" })).toBeTruthy();
    expect(storage.writes).toBe(0);
    expect(aliasCells()).toEqual(["Alice", "Bob"]);
  });
});

describe("ImportDialog rejection", () => {
  it("shows the codec reason, keeps the dialog open and leaves the board untouched", async () => {
    const { storage, user } = renderScreen();
    const dialog = await openImport(user);

    await user.upload(
      within(dialog).getByLabelText("Leaderboard file"),
      rawFile("{ this is not json"),
    );

    expect((await within(dialog).findByRole("alert")).textContent).toBe(
      "The file is not valid JSON.",
    );
    expect(storage.writes).toBe(0);
    expect(aliasCells()).toEqual(["Alice", "Bob"]);
    expect(
      (within(dialog).getByRole("button", { name: "Replace board" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });

  it("surfaces the unsupported schema version from the codec", async () => {
    const { storage, user } = renderScreen();
    const dialog = await openImport(user);

    await user.upload(
      within(dialog).getByLabelText("Leaderboard file"),
      rawFile(
        JSON.stringify({
          schemaVersion: 2,
          exportedAt: "2026-12-09T12:00:00Z",
          aliases: [],
        }),
      ),
    );

    expect((await within(dialog).findByRole("alert")).textContent).toMatch(
      /unsupported schema version/i,
    );
    expect(storage.writes).toBe(0);
  });
});

describe("ImportDialog focus and repeat selection", () => {
  it("moves focus into the dialog and keeps Replace off the default focus", async () => {
    const { user } = renderScreen();
    const dialog = await openImport(user);
    const input = within(dialog).getByLabelText("Leaderboard file");
    const replace = within(dialog).getByRole("button", { name: "Replace board" });

    expect(document.activeElement).toBe(input);
    expect((replace as HTMLButtonElement).disabled).toBe(true);

    await user.upload(input, boardFile([zoe]));
    const cancel = within(dialog).getByRole("button", { name: "Cancel" });
    await within(dialog).findByText(/1 aliases and 3 recorded plays/);

    expect(document.activeElement).toBe(cancel);
    expect(document.activeElement).not.toBe(replace);

    // Tab cycles through the dialog and never escapes it.
    await user.tab();
    expect(document.activeElement).toBe(replace);
    await user.tab();
    expect(document.activeElement).toBe(input);
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(replace);
  });

  it("accepts the same file twice because the input resets after each attempt", async () => {
    const { storage, user } = renderScreen();
    const dialog = await openImport(user);
    const input = within(dialog).getByLabelText("Leaderboard file") as HTMLInputElement;
    const file = boardFile([zoe]);

    await user.upload(input, file);
    await within(dialog).findByText(/1 aliases and 3 recorded plays/);
    expect(input.value).toBe("");

    await user.upload(input, file);
    expect(
      await within(dialog).findByText(/1 aliases and 3 recorded plays/),
    ).toBeTruthy();
    expect(within(dialog).queryByRole("alert")).toBeNull();

    await user.click(within(dialog).getByRole("button", { name: "Replace board" }));
    expect(storage.writes).toBe(1);
    expect(aliasCells()).toEqual(["Zoe"]);
  });
});
