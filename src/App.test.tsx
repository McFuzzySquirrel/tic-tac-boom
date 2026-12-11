import { StrictMode } from "react";

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { LEDGER_STORAGE_KEY, createLedgerStore, type LedgerStorage } from "./leaderboard/store";
import App from "./App";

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

beforeEach(() => {
  window.localStorage.clear();
});

describe("App", () => {
  it("renders the product title", () => {
    render(<App />);

    const title = screen.getByRole("heading", { level: 1, name: "Tic Tac Boom" });

    expect(title.textContent).toBe("Tic Tac Boom");
  });

  it("switches from the start screen to the match and back with names prefilled", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.type(screen.getByLabelText("Player 1 (X)"), "Alice");
    await user.type(screen.getByLabelText("Player 2 (O)"), "Bob");
    await user.click(screen.getByRole("button", { name: "Start match" }));

    expect(screen.getByRole("button", { name: "Quit match" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("Alice");
    expect(screen.getByRole("status").textContent).toContain("(X)");

    await user.click(screen.getByRole("button", { name: "Quit match" }));
    await user.click(screen.getByRole("button", { name: "Quit" }));

    expect(screen.getByRole("heading", { level: 1, name: "Tic Tac Boom" })).toBeTruthy();
    expect((screen.getByLabelText("Player 1 (X)") as HTMLInputElement).value).toBe("Alice");
    expect((screen.getByLabelText("Player 2 (O)") as HTMLInputElement).value).toBe("Bob");
    expect(
      (screen.getByRole("button", { name: "Start match" }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  it("starts Ultimate only when selected and remembers the mode when returning to setup", async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(
      (screen.getByRole("radio", { name: /classic/i }) as HTMLInputElement).checked,
    ).toBe(true);
    await user.click(screen.getByRole("radio", { name: /ultimate/i }));
    await user.type(screen.getByLabelText("Player 1 (X)"), "Alice");
    await user.type(screen.getByLabelText("Player 2 (O)"), "Bob");
    await user.click(screen.getByRole("button", { name: "Start match" }));

    expect(screen.getByText("Ultimate mode")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("choose an open mini-board");

    await user.click(screen.getByRole("button", { name: "Quit match" }));
    await user.click(screen.getByRole("button", { name: "Quit" }));

    expect((screen.getByRole("radio", { name: /ultimate/i }) as HTMLInputElement).checked).toBe(
      true,
    );
    expect((screen.getByLabelText("Player 1 (X)") as HTMLInputElement).value).toBe("Alice");
    expect((screen.getByLabelText("Player 2 (O)") as HTMLInputElement).value).toBe("Bob");
  });

  it("keeps solo play out of remembered aliases and the leaderboard", async () => {
    const storage = new MemoryStorage();
    const store = createLedgerStore(storage);
    store.saveSlots({ X: "Old X", O: "Old O" });
    storage.writes = 0;
    const onMatchFinished = vi.fn();
    const user = userEvent.setup();

    render(
      <App
        store={store}
        onMatchFinished={onMatchFinished}
        rng={() => 0.9}
      />,
    );

    await user.click(screen.getByRole("radio", { name: /play solo/i }));
    await user.type(screen.getByLabelText("Your alias"), "Casey");
    await user.click(screen.getByRole("button", { name: "Start solo game" }));

    expect(screen.getByRole("list", { name: "Players" }).textContent).toContain("Casey");
    expect(screen.getByRole("list", { name: "Players" }).textContent).toContain("Computer");
    expect(storage.writes).toBe(0);
    expect(store.load().ledger.slots).toEqual({ X: "Old X", O: "Old O" });
    expect(store.load().ledger.entries).toEqual([]);
    expect(onMatchFinished).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Quit match" }));
    await user.click(screen.getByRole("button", { name: "Quit" }));
    expect((screen.getByLabelText("Player 1 (X)") as HTMLInputElement).value).toBe("Old X");
    expect((screen.getByLabelText("Player 2 (O)") as HTMLInputElement).value).toBe("Old O");
  });

  it("does not record a completed solo match or replace remembered aliases", async () => {
    const storage = new MemoryStorage();
    const store = createLedgerStore(storage);
    store.saveSlots({ X: "Old X", O: "Old O" });
    storage.writes = 0;
    const onMatchFinished = vi.fn();
    const user = userEvent.setup();

    render(
      <App
        store={store}
        onMatchFinished={onMatchFinished}
        rng={() => 0.9}
      />,
    );

    await user.click(screen.getByRole("radio", { name: /play solo/i }));
    await user.type(screen.getByLabelText("Your alias"), "Casey");
    await user.click(screen.getByRole("button", { name: "Start solo game" }));
    await user.click(square(0));
    await waitFor(() => expect(square(4).getAttribute("aria-label")).toBe("Square 5, O"));
    await user.click(square(1));
    await waitFor(() => expect(square(2).getAttribute("aria-label")).toBe("Square 3, O"));
    await user.click(square(5));

    expect(await screen.findByRole("heading", { name: "Computer wins!" })).toBeTruthy();
    expect(onMatchFinished).not.toHaveBeenCalled();
    expect(storage.writes).toBe(0);
    expect(store.load().ledger.entries).toEqual([]);
    expect(store.load().ledger.slots).toEqual({ X: "Old X", O: "Old O" });
  });
});

describe("App ledger wiring", () => {
  it("prefills the start screen from the remembered alias slots", async () => {
    const storage = new MemoryStorage();
    createLedgerStore(storage).saveSlots({ X: "Alice", O: "Bob" });

    render(<App store={createLedgerStore(storage)} />);

    expect((screen.getByLabelText("Player 1 (X)") as HTMLInputElement).value).toBe("Alice");
    expect((screen.getByLabelText("Player 2 (O)") as HTMLInputElement).value).toBe("Bob");
  });

  it("records a finished match exactly once and remembers the aliases", async () => {
    const storage = new MemoryStorage();
    const store = createLedgerStore(storage);
    const onMatchFinished = vi.fn();
    const user = userEvent.setup();

    render(
      <StrictMode>
        <App store={store} onMatchFinished={onMatchFinished} rng={() => 0.9} />
      </StrictMode>,
    );

    await user.type(screen.getByLabelText("Player 1 (X)"), "Alice");
    await user.type(screen.getByLabelText("Player 2 (O)"), "Bob");
    await user.click(screen.getByRole("button", { name: "Start match" }));
    await playXWin(user);

    expect(onMatchFinished).toHaveBeenCalledTimes(1);
    // One write saves the slots at match start, the other records the result.
    expect(storage.writes).toBe(2);

    const loaded = store.load();
    expect(loaded.status).toBe("ok");
    expect(loaded.ledger.entries).toEqual([
      {
        name: "Alice",
        plays: 1,
        wins: 1,
        draws: 0,
        losses: 0,
        blownUp: 0,
        bombsSurvived: 0,
      },
      {
        name: "Bob",
        plays: 1,
        wins: 0,
        draws: 0,
        losses: 1,
        blownUp: 0,
        bombsSurvived: 0,
      },
    ]);
    expect(loaded.ledger.slots).toEqual({ X: "Alice", O: "Bob" });
  });

  it("leaves the ledger untouched when a match is abandoned", async () => {
    const storage = new MemoryStorage();
    const store = createLedgerStore(storage);
    const user = userEvent.setup();

    render(<App store={store} rng={() => 0.9} />);

    await user.type(screen.getByLabelText("Player 1 (X)"), "Alice");
    await user.type(screen.getByLabelText("Player 2 (O)"), "Bob");
    await user.click(screen.getByRole("button", { name: "Start match" }));
    await user.click(square(0));
    await user.click(screen.getByRole("button", { name: "Quit match" }));
    await user.click(screen.getByRole("button", { name: "Quit" }));

    const loaded = store.load();
    expect(loaded.ledger.entries).toEqual([]);
    // Only the start-of-match slot write happened.
    expect(storage.writes).toBe(1);
  });

  it("shows a dismissible not-saved notice and keeps the match playable when storage fails", async () => {
    const storage = new MemoryStorage();
    storage.failWrites = true;
    const store = createLedgerStore(storage);
    const user = userEvent.setup();

    render(<App store={store} rng={() => 0.9} />);

    await user.type(screen.getByLabelText("Player 1 (X)"), "Alice");
    await user.type(screen.getByLabelText("Player 2 (O)"), "Bob");
    await user.click(screen.getByRole("button", { name: "Start match" }));

    expect(screen.getByText(/records are not being saved/i)).toBeTruthy();
    // Starting the match was not blocked by the failed slot write.
    expect(screen.getByRole("group", { name: "Game board" })).toBeTruthy();

    await user.click(square(0));
    expect(square(0).getAttribute("aria-label")).toBe("Square 1, X");

    await user.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByText(/records are not being saved/i)).toBeNull();
    expect(screen.getByRole("group", { name: "Game board" })).toBeTruthy();
  });

  it("surfaces corrupt stored data as a dismissible notice on the start screen", async () => {
    const storage = new MemoryStorage();
    storage.seed(LEDGER_STORAGE_KEY, "{not json");
    const user = userEvent.setup();

    render(<App store={createLedgerStore(storage)} />);

    expect(screen.getByText(/could not be read/i)).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: "Tic Tac Boom" })).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByText(/could not be read/i)).toBeNull();
  });
});
