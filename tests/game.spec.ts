import { expect, test, type Page } from "@playwright/test";

/**
 * Browser verification for GAME-FR-05, GAME-FR-07 and PRD-ACC-01.
 *
 * Seed 1 was checked against the running app: its first match contains a bomb
 * that removes a mark and a bomb that fizzles, and it ends in an X win; the
 * rematch continues the same stream and ends in a draw. Moves are chosen from
 * the visible board (win, block, centre, corners, edges), so the journey does
 * not depend on how many samples the engine consumes internally.
 */
const SEED = 1;
const ALIAS_X = "Rin";
const ALIAS_O = "Sol";
const LEDGER_KEY = "tictacboom.ledger.v1";

type Mark = "X" | "O";
type Cell = Mark | "";

interface BombObservation {
  /** One-based square number named by the live status. */
  square: number;
  /** The mark standing on that square while the bomb was pending. */
  markBefore: Cell;
  /** The removed mark, or null for a fizzle. */
  removed: Mark | null;
}

interface LedgerEntry {
  name: string;
  plays: number;
  wins: number;
  draws: number;
  losses: number;
  blownUp: number;
  bombsSurvived: number;
}

interface StoredLedger {
  schemaVersion: number;
  aliases: LedgerEntry[];
  slots: { X: string; O: string };
}

/** The eight lines, used only to choose a plausible human move. */
const LINES: ReadonlyArray<ReadonlyArray<number>> = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

const PREFERRED_EMPTY_ORDER = [4, 0, 2, 6, 8, 1, 3, 5, 7] as const;
const MAX_PLACEMENTS = 40;

function square(page: Page, index: number) {
  return page.locator(`[data-square="${index}"]`);
}

function board(page: Page) {
  return page.getByRole("group", { name: "Game board" });
}

function liveStatus(page: Page) {
  return page.getByRole("status");
}

function resultHeading(page: Page) {
  return page.getByRole("heading", { level: 2 });
}

function trackBrowserErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(message.text());
    }
  });
  return errors;
}

/** Choose a square the way a player would: win, block, centre, corners, edges. */
function chooseMove(mark: Mark, cells: readonly Cell[]): number {
  const lineToComplete = (owner: Mark): number | null => {
    for (const line of LINES) {
      const owned = line.filter((index) => cells[index] === owner).length;
      const empty = line.filter((index) => cells[index] === "");
      if (owned === 2 && empty.length === 1) {
        return empty[0] ?? null;
      }
    }
    return null;
  };

  const winning = lineToComplete(mark);
  if (winning !== null) {
    return winning;
  }

  const blocking = lineToComplete(mark === "X" ? "O" : "X");
  if (blocking !== null) {
    return blocking;
  }

  const preferred = PREFERRED_EMPTY_ORDER.find((index) => cells[index] === "");
  if (preferred !== undefined) {
    return preferred;
  }

  throw new Error("No empty square is available before the result screen appeared.");
}

async function readBoard(page: Page): Promise<Cell[]> {
  return page.$$eval("[data-square]", (squares) =>
    squares.map((element) => (element.getAttribute("data-mark") ?? "") as Cell),
  );
}

async function matchHasResult(page: Page): Promise<boolean> {
  return (await resultHeading(page).count()) > 0;
}

/**
 * Open the app with the committed seed, then freeze page time after the start
 * screen has rendered. Freezing before the first roll means a pending bomb
 * cannot resolve behind an assertion.
 */
async function openApp(page: Page): Promise<void> {
  await page.clock.install({ time: new Date("2026-01-01T10:00:00Z") });
  await page.goto(`/?seed=${SEED}`);
  await expect(page.getByRole("heading", { level: 1, name: "Tic Tac Boom" })).toBeVisible();
  await page.clock.pauseAt(new Date("2026-01-01T10:00:05Z"));
}

/** Enter both aliases and start the match with Tab, typing and Enter only. */
async function startMatchWithKeyboard(page: Page): Promise<void> {
  await page.keyboard.press("Tab");
  await expect(page.getByRole("radio", { name: /two players/i })).toBeFocused();
  await expect(page.getByRole("radio", { name: /two players/i })).toBeChecked();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("radio", { name: /classic/i })).toBeFocused();
  await expect(page.getByRole("radio", { name: /classic/i })).toBeChecked();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Player 1 (X)")).toBeFocused();
  await page.keyboard.type(ALIAS_X);
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Player 2 (O)")).toBeFocused();
  await page.keyboard.type(ALIAS_O);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Swap players" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Start match" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(board(page)).toBeVisible();
  await expect(square(page, 0)).toBeFocused();
}

/** Arrow-key the board's roving focus from wherever it is to `index`. */
async function focusSquare(page: Page, index: number): Promise<void> {
  const focused = page.locator("[data-square]:focus");
  await expect(focused).toHaveCount(1);
  const current = Number(await focused.getAttribute("data-square"));
  const vertical = Math.floor(index / 3) - Math.floor(current / 3);
  const horizontal = (index % 3) - (current % 3);

  for (let step = 0; step < Math.abs(vertical); step += 1) {
    await page.keyboard.press(vertical > 0 ? "ArrowDown" : "ArrowUp");
  }
  for (let step = 0; step < Math.abs(horizontal); step += 1) {
    await page.keyboard.press(horizontal > 0 ? "ArrowRight" : "ArrowLeft");
  }

  await expect(square(page, index)).toBeFocused();
}

/**
 * Place a mark on an empty square using only the keyboard and prove the mark
 * landed. Requiring an empty target catches a journey that has drifted from
 * the board the player is actually looking at.
 */
async function placeMark(page: Page, index: number, mark: Mark): Promise<void> {
  const target = square(page, index);
  await expect(target).toHaveAttribute("data-mark", "");
  await focusSquare(page, index);
  await page.keyboard.press("Enter");
  await expect(target).toHaveAttribute("data-mark", mark);
}

/**
 * If the turn rolled a detonation, prove the GAME-FR-05 contract:
 * - the target is fixed and named while the board is locked,
 * - a placement attempt during the pending bomb changes nothing,
 * - the removal lands only when the commit fires (a fizzle changes nothing),
 * - the board unlocks afterwards.
 *
 * The clock advance is deliberately generous; Presentation owns the real fuse
 * duration and this spec does not assert animation timing.
 */
async function resolvePendingBomb(page: Page): Promise<BombObservation | null> {
  const status = liveStatus(page);
  const text = (await status.textContent()) ?? "";
  if (!text.includes("The board is locked.")) {
    return null;
  }

  const named = /bomb incoming on square (\d+)/.exec(text);
  expect(named).not.toBeNull();
  const squareIndex = Number(named?.[1]) - 1;
  const before = await readBoard(page);

  await expect(board(page)).toHaveAttribute("data-disabled", "true");
  await expect(board(page)).toHaveAttribute("aria-disabled", "true");
  await expect(square(page, squareIndex)).toHaveAttribute(
    "data-mark",
    before[squareIndex] ?? "",
  );

  // A placement attempt while the bomb is pending must be refused.
  const attempt = before.findIndex((cell, index) => cell === "" && index !== squareIndex);
  expect(attempt).toBeGreaterThanOrEqual(0);
  await focusSquare(page, attempt);
  await page.keyboard.press("Enter");
  await expect(square(page, attempt)).toHaveAttribute("data-mark", "");
  expect(await readBoard(page)).toEqual(before);
  await expect(status).toContainText("The board is locked.");

  // Commit the outcome the engine fixed at roll time.
  await page.clock.runFor(2_000);
  await expect(status).not.toContainText("The board is locked.");
  await expect(board(page)).not.toHaveAttribute("data-disabled", "true");
  const after = await readBoard(page);
  const markBefore = before[squareIndex] ?? "";

  if (markBefore === "") {
    // A fizzle changes nothing at all.
    expect(after).toEqual(before);
    return { square: squareIndex + 1, markBefore, removed: null };
  }

  // A hit removes exactly the mark fixed at roll time, leaving everything else.
  expect(after[squareIndex]).toBe("");
  const changed = before
    .map((cell, index) => (cell !== after[index] ? index : -1))
    .filter((index) => index >= 0);
  expect(changed).toEqual([squareIndex]);
  return { square: squareIndex + 1, markBefore, removed: markBefore };
}

/** Play the visible match to its end screen, returning every bomb observed. */
async function playMatchWithKeyboard(page: Page): Promise<BombObservation[]> {
  const bombs: BombObservation[] = [];

  for (let placement = 0; placement < MAX_PLACEMENTS; placement += 1) {
    if (await matchHasResult(page)) {
      return bombs;
    }

    const cells = await readBoard(page);
    const activeMark = (await board(page).getAttribute("data-active-mark")) as Mark;
    await placeMark(page, chooseMove(activeMark, cells), activeMark);

    const bomb = await resolvePendingBomb(page);
    if (bomb !== null) {
      bombs.push(bomb);
    }
  }

  throw new Error(`The match did not finish within ${MAX_PLACEMENTS} placements.`);
}

async function readLedger(page: Page): Promise<StoredLedger | null> {
  const raw = await page.evaluate((key) => window.localStorage.getItem(key), LEDGER_KEY);
  return raw === null ? null : (JSON.parse(raw) as StoredLedger);
}

/** Wait for the finished match to be recorded, then assert the exact aggregates. */
async function expectLedgerEntries(page: Page, entries: LedgerEntry[]): Promise<void> {
  await expect
    .poll(async () => {
      const ledger = await readLedger(page);
      return ledger === null ? null : JSON.stringify(ledger.aliases);
    })
    .toBe(JSON.stringify(entries));

  const ledger = await readLedger(page);
  expect(ledger?.schemaVersion).toBe(1);
  expect(ledger?.slots).toEqual({ X: ALIAS_X, O: ALIAS_O });
}

const FIRST_MATCH_LEDGER: LedgerEntry[] = [
  {
    name: ALIAS_X,
    plays: 1,
    wins: 1,
    draws: 0,
    losses: 0,
    blownUp: 0,
    bombsSurvived: 2,
  },
  {
    name: ALIAS_O,
    plays: 1,
    wins: 0,
    draws: 0,
    losses: 1,
    blownUp: 1,
    bombsSurvived: 1,
  },
];

const SECOND_MATCH_LEDGER: LedgerEntry[] = [
  {
    name: ALIAS_X,
    plays: 2,
    wins: 1,
    draws: 1,
    losses: 0,
    blownUp: 0,
    bombsSurvived: 2,
  },
  {
    name: ALIAS_O,
    plays: 2,
    wins: 0,
    draws: 1,
    losses: 1,
    blownUp: 1,
    bombsSurvived: 1,
  },
];

test("a keyboard match locks the board for a bomb that removes a mark, then records the match and its rematch", async ({
  page,
}) => {
  const browserErrors = trackBrowserErrors(page);
  await openApp(page);
  await startMatchWithKeyboard(page);

  const firstMatchBombs = await playMatchWithKeyboard(page);
  await expect(resultHeading(page)).toHaveText("Rin wins!");
  expect(firstMatchBombs.length).toBeGreaterThanOrEqual(1);
  await expect(page.getByText(`Detonations: ${firstMatchBombs.length}`)).toBeVisible();

  // The seeded journey proves a detonation and a real removal, not a fizzle.
  const removals = firstMatchBombs.filter((bomb) => bomb.removed !== null);
  expect(removals.length).toBeGreaterThanOrEqual(1);
  expect(firstMatchBombs.some((bomb) => bomb.removed === null)).toBe(true);

  await expectLedgerEntries(page, FIRST_MATCH_LEDGER);

  // Rematch is reached from the focused result heading with the keyboard only.
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Rematch" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(square(page, 0)).toBeFocused();
  await expect(resultHeading(page)).toHaveCount(0);

  const secondMatchBombs = await playMatchWithKeyboard(page);
  await expect(resultHeading(page)).toHaveText("It's a draw!");
  await expect(page.getByText(`Detonations: ${secondMatchBombs.length}`)).toBeVisible();
  await expectLedgerEntries(page, SECOND_MATCH_LEDGER);

  expect(browserErrors).toEqual([]);
});

test("quitting mid-match by keyboard leaves the ledger unchanged", async ({ page }) => {
  const browserErrors = trackBrowserErrors(page);
  await openApp(page);
  await startMatchWithKeyboard(page);

  // Starting a match stores the alias slots; no alias has been recorded yet.
  const rawBeforeQuit = await page.evaluate((key) => window.localStorage.getItem(key), LEDGER_KEY);
  expect((await readLedger(page))?.aliases).toEqual([]);

  const cells = await readBoard(page);
  const activeMark = (await board(page).getAttribute("data-active-mark")) as Mark;
  await placeMark(page, chooseMove(activeMark, cells), activeMark);
  await resolvePendingBomb(page);
  expect(await matchHasResult(page)).toBe(false);

  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Quit match" })).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(page.getByRole("dialog", { name: "Quit this match?" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Keep playing" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Quit", exact: true })).toBeFocused();
  await page.keyboard.press("Enter");

  // Back on the start screen with the same aliases and no new record.
  await expect(page.getByRole("button", { name: "Start match" })).toBeVisible();
  await expect(page.getByLabel("Player 1 (X)")).toHaveValue(ALIAS_X);
  await expect(page.getByLabel("Player 2 (O)")).toHaveValue(ALIAS_O);
  const rawAfterQuit = await page.evaluate((key) => window.localStorage.getItem(key), LEDGER_KEY);
  expect(rawAfterQuit).toBe(rawBeforeQuit);

  expect(browserErrors).toEqual([]);
});
