import { readFile } from "node:fs/promises";

import { expect, test, type Download, type Page } from "@playwright/test";

/**
 * Browser verification for the leaderboard file journey: LB-FR-01 ranking and
 * counters, LB-FR-06 delete/reset confirmations, LB-FR-03 export download and
 * LB-FR-04 import preview, replacement and rejection.
 *
 * Every match runs on the seeded stream from GAME-6. Seed 1 produces an X win
 * in the first match and a draw in the rematch, with one mark removal and one
 * fizzle in the first match. The leaderboard is always reached through the
 * visible controls; storage is never written or read directly.
 */
const SEED = 1;
const ALIAS_X = "Rin";
const ALIAS_O = "Sol";

const DOWNLOAD_NAME = /^tic-tac-boom-leaderboard-\d{4}-\d{2}-\d{2}\.json$/;
const ISO_TIMESTAMP =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

type Mark = "X" | "O";
type Cell = Mark | "";

interface LeaderboardRow {
  rank: string;
  alias: string;
  plays: string;
  wins: string;
  draws: string;
  losses: string;
  blownUp: string;
  bombsSurvived: string;
  winRate: string;
}

interface LeaderboardFile {
  schemaVersion: number;
  exportedAt: string;
  aliases: Array<{
    name: string;
    plays: number;
    wins: number;
    draws: number;
    losses: number;
    blownUp: number;
    bombsSurvived: number;
  }>;
}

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

function leaderboardHeading(page: Page) {
  return page.getByRole("heading", { level: 1, name: "Leaderboard" });
}

function trackBrowserErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(message.text());
    }
  });
  page.on("requestfailed", (request) => {
    if (request.url().startsWith("http")) {
      errors.push(`${request.url()} — ${request.failure()?.errorText ?? "request failed"}`);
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

/**
 * Open the app on the committed seed and freeze page time after the start
 * screen renders. A pending bomb then cannot resolve behind an assertion.
 */
async function openSeededApp(page: Page): Promise<void> {
  await page.clock.install({ time: new Date("2026-01-01T10:00:00Z") });
  await page.goto(`/?seed=${SEED}`);
  await expect(page.getByRole("heading", { level: 1, name: "Tic Tac Boom" })).toBeVisible();
  await page.clock.pauseAt(new Date("2026-01-01T10:00:05Z"));
}

async function startMatch(page: Page, aliasX: string, aliasO: string): Promise<void> {
  await page.getByLabel("Player 1 (X)").fill(aliasX);
  await page.getByLabel("Player 2 (O)").fill(aliasO);
  await page.getByRole("button", { name: "Start match" }).click();
  await expect(board(page)).toBeVisible();
  await expect(square(page, 0)).toBeFocused();
}

/**
 * Commit a pending bomb on the fake clock. The status region names the locked
 * square; the generous advance is only a clock step, not an asserted fuse
 * duration (Presentation owns that timing).
 */
async function settlePendingBomb(page: Page): Promise<void> {
  const text = (await liveStatus(page).textContent()) ?? "";
  if (!text.includes("The board is locked.")) {
    return;
  }
  const sequence = page.locator("[data-bomb-phase]");
  await expect(sequence).toHaveAttribute("data-bomb-phase", "fuse");
  const outcome = await sequence.getAttribute("data-bomb-outcome");
  await page.clock.runFor(899);
  await expect(sequence).toHaveAttribute("data-bomb-phase", "fuse");
  await page.clock.runFor(1);
  await expect(sequence).toHaveAttribute(
    "data-bomb-phase",
    outcome === "fizzle" ? "fizzle" : "burst",
  );
  await page.clock.runFor(400);
  await expect(sequence).toHaveAttribute("data-bomb-phase", "idle");
  await expect(liveStatus(page)).not.toContainText("The board is locked.");
  await expect(board(page)).not.toHaveAttribute("data-disabled", "true");
}

/** Play the visible match to its end screen, letting the clock settle bombs. */
async function playVisibleMatch(page: Page): Promise<void> {
  for (let placement = 0; placement < MAX_PLACEMENTS; placement += 1) {
    if ((await resultHeading(page).count()) > 0) {
      return;
    }

    const cells = await readBoard(page);
    const activeMark = (await board(page).getAttribute("data-active-mark")) as Mark;
    const index = chooseMove(activeMark, cells);
    const target = square(page, index);
    await expect(target).toHaveAttribute("data-mark", "");
    await target.click();
    await expect(target).toHaveAttribute("data-mark", activeMark);
    await settlePendingBomb(page);
  }

  throw new Error(`The match did not finish within ${MAX_PLACEMENTS} placements.`);
}

async function playSeededMatchPair(page: Page): Promise<void> {
  await openSeededApp(page);
  await startMatch(page, ALIAS_X, ALIAS_O);

  await playVisibleMatch(page);
  await expect(resultHeading(page)).toHaveText("Rin wins!");

  await page.getByRole("button", { name: "Rematch" }).click();
  await expect(resultHeading(page)).toHaveCount(0);
  await expect(square(page, 0)).toBeFocused();

  await playVisibleMatch(page);
  await expect(resultHeading(page)).toHaveText("It's a draw!");
}

/** Two finished matches, then the leaderboard from the end screen. */
async function openLeaderboardAfterTwoMatches(page: Page): Promise<void> {
  await playSeededMatchPair(page);
  await page.getByRole("button", { name: "Leaderboard" }).click();
  await expect(leaderboardHeading(page)).toBeVisible();
}

function cell(row: ReturnType<Page["locator"]>, label: string) {
  return row.locator(`td[data-label="${label}"]`);
}

async function text(row: ReturnType<Page["locator"]>, label: string): Promise<string> {
  return ((await cell(row, label).textContent()) ?? "").trim();
}

async function readLeaderboardRows(page: Page): Promise<LeaderboardRow[]> {
  const rows = page.locator("tbody tr");
  const count = await rows.count();
  const result: LeaderboardRow[] = [];

  for (let index = 0; index < count; index += 1) {
    const row = rows.nth(index);
    result.push({
      rank: (await text(row, "Rank")).match(/#\d+/)?.[0] ?? "",
      alias: await text(row, "Alias"),
      plays: await text(row, "Plays"),
      wins: await text(row, "Wins"),
      draws: await text(row, "Draws"),
      losses: await text(row, "Losses"),
      blownUp: await text(row, "Blown up"),
      bombsSurvived: await text(row, "Bombs survived"),
      winRate: await text(row, "Win rate"),
    });
  }

  return result;
}

async function deleteAlias(page: Page, name: string): Promise<void> {
  await page.getByRole("button", { name: `Delete ${name}` }).click();
  const dialog = page.getByRole("dialog", { name: `Delete ${name}?` });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(`record for ${name}`);
  await dialog.getByRole("button", { name: "Delete record" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("button", { name: `Delete ${name}` })).toHaveCount(0);
}

function invalidFile() {
  return {
    name: "not-a-leaderboard.json",
    mimeType: "application/json",
    buffer: Buffer.from("{\"schemaVersion\": 1, \"aliases\": [", "utf8"),
  };
}

function capturedFile(download: Download, contents: string) {
  return {
    name: download.suggestedFilename(),
    mimeType: "application/json",
    buffer: Buffer.from(contents, "utf8"),
  };
}

test("two seeded matches rank both aliases with their counters, and deleting one alias removes only its row", async ({
  page,
}) => {
  const browserErrors = trackBrowserErrors(page);
  await openLeaderboardAfterTwoMatches(page);

  await expect(page.locator("tbody tr")).toHaveCount(2);
  expect(await readLeaderboardRows(page)).toEqual([
    {
      rank: "#1",
      alias: ALIAS_X,
      plays: "2",
      wins: "1",
      draws: "1",
      losses: "0",
      blownUp: "0",
      bombsSurvived: "2",
      winRate: "50.0%",
    },
    {
      rank: "#2",
      alias: ALIAS_O,
      plays: "2",
      wins: "0",
      draws: "1",
      losses: "1",
      blownUp: "1",
      bombsSurvived: "1",
      winRate: "0.0%",
    },
  ]);

  await deleteAlias(page, ALIAS_O);
  await expect(page.locator("tbody tr")).toHaveCount(1);
  expect(await readLeaderboardRows(page)).toEqual([
    {
      rank: "#1",
      alias: ALIAS_X,
      plays: "2",
      wins: "1",
      draws: "1",
      losses: "0",
      blownUp: "0",
      bombsSurvived: "2",
      winRate: "50.0%",
    },
  ]);
  await expect(page.getByRole("button", { name: `Delete ${ALIAS_O}` })).toHaveCount(0);

  expect(browserErrors).toEqual([]);
});

test("an invalid upload shows its reason and leaves the visible board unchanged", async ({
  page,
}) => {
  const browserErrors = trackBrowserErrors(page);
  await openSeededApp(page);
  await startMatch(page, ALIAS_X, ALIAS_O);
  await playVisibleMatch(page);
  await page.getByRole("button", { name: "Leaderboard" }).click();
  await expect(leaderboardHeading(page)).toBeVisible();

  const before = await readLeaderboardRows(page);
  expect(before).toHaveLength(2);

  await page.getByRole("button", { name: "Import" }).click();
  const dialog = page.getByRole("dialog", { name: "Import leaderboard" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Leaderboard file").setInputFiles(invalidFile());
  await expect(dialog.getByRole("alert")).toHaveText("The file is not valid JSON.");
  await expect(dialog.getByRole("button", { name: "Replace board" })).toBeDisabled();

  // The same rows, counters and ranks survive the rejected upload.
  expect(await readLeaderboardRows(page)).toEqual(before);

  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);
  expect(await readLeaderboardRows(page)).toEqual(before);

  expect(browserErrors).toEqual([]);
});

test("exporting downloads a dated schemaVersion 1 file that restores the board after reset", async ({
  page,
}) => {
  const browserErrors = trackBrowserErrors(page);
  await openLeaderboardAfterTwoMatches(page);

  // Remove the winner, leaving a zero-win alias: LB-FR-03 exports every alias.
  await deleteAlias(page, ALIAS_X);

  // LB-FR-03: the file journey starts from a visible Export control.
  const exportButton = page.getByRole("button", { name: "Export" });
  await expect(
    exportButton,
    "LB-FR-03 requires the leaderboard to offer an Export control that starts the download",
  ).toBeVisible();

  const downloadPromise = page.waitForEvent("download");
  await exportButton.click();
  const download = await downloadPromise;

  expect(download.suggestedFilename()).toMatch(DOWNLOAD_NAME);

  const path = await download.path();
  expect(path, "the download must be saved so its contents can be imported").not.toBeNull();
  const exportedText = await readFile(path as string, "utf8");
  const exported = JSON.parse(exportedText) as LeaderboardFile;

  expect(exported.schemaVersion).toBe(1);
  expect(exported.exportedAt).toMatch(ISO_TIMESTAMP);
  expect(exported.aliases).toEqual([
    {
      name: ALIAS_O,
      plays: 2,
      wins: 0,
      draws: 1,
      losses: 1,
      blownUp: 1,
      bombsSurvived: 1,
    },
  ]);

  // LB-FR-06: the separate reset confirmation empties the board.
  await page.getByRole("button", { name: "Reset leaderboard" }).click();
  const resetDialog = page.getByRole("dialog", { name: "Reset leaderboard?" });
  await expect(resetDialog).toContainText("every record and both remembered names");
  await resetDialog.getByRole("button", { name: "Reset everything" }).click();
  await expect(resetDialog).toHaveCount(0);
  await expect(page.getByText("No matches have been recorded yet.")).toBeVisible();
  await expect(page.locator("tbody tr")).toHaveCount(0);

  // LB-FR-04: preview, confirm, and restore the captured file exactly.
  await page.getByRole("button", { name: "Import" }).click();
  const importDialog = page.getByRole("dialog", { name: "Import leaderboard" });
  await expect(importDialog).toBeVisible();
  await importDialog.getByLabel("Leaderboard file").setInputFiles(
    capturedFile(download, exportedText),
  );
  await expect(importDialog).toContainText(
    "Replace the current board with 1 aliases and 2 recorded plays?",
  );
  await importDialog.getByRole("button", { name: "Replace board" }).click();
  await expect(importDialog).toHaveCount(0);

  expect(await readLeaderboardRows(page)).toEqual([
    {
      rank: "#1",
      alias: ALIAS_O,
      plays: "2",
      wins: "0",
      draws: "1",
      losses: "1",
      blownUp: "1",
      bombsSurvived: "1",
      winRate: "0.0%",
    },
  ]);
  await expect(page.getByRole("button", { name: `Delete ${ALIAS_X}` })).toHaveCount(0);

  expect(browserErrors).toEqual([]);
});
