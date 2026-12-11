import { expect, test, type Page } from "@playwright/test";

const SEED = 19;
const CLOCK_START = new Date("2026-01-01T10:00:00Z");

function trackBrowserErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(message.text());
    }
  });
  page.on("requestfailed", (request) => errors.push(`Request failed: ${request.url()}`));
  page.on("request", (request) => {
    if (new URL(request.url()).origin !== "http://127.0.0.1:5173") {
      errors.push(`Unexpected network request: ${request.url()}`);
    }
  });
  return errors;
}

async function openApp(page: Page): Promise<string[]> {
  const errors = trackBrowserErrors(page);
  await page.clock.install({ time: CLOCK_START });
  await page.goto(`/?seed=${SEED}`);
  await expect(page.getByRole("heading", { level: 1, name: "Tic Tac Boom" })).toBeVisible();
  await page.clock.pauseAt(new Date(CLOCK_START.getTime() + 5_000));
  return errors;
}

async function finishComputerTurnIfBomb(page: Page): Promise<void> {
  const status = page.getByRole("status");
  await expect(status).toContainText(/Computer \([XO]\) is thinking|bomb incoming/);

  async function resolveBombIfPending(): Promise<void> {
    if (!(await status.innerText()).includes("bomb incoming")) {
      return;
    }
    const sequence = page.locator("[data-bomb-phase]");
    await expect(sequence).toHaveAttribute("data-bomb-phase", "fuse");
    await page.clock.runFor(899);
    await expect(sequence).toHaveAttribute("data-bomb-phase", "fuse");
    await page.clock.runFor(1);
    await expect(sequence).not.toHaveAttribute("data-bomb-phase", "fuse");
    await page.clock.runFor(400);
    await expect(sequence).toHaveAttribute("data-bomb-phase", "idle");
  }

  for (let step = 0; step < 3; step += 1) {
    await resolveBombIfPending();
    const currentStatus = await status.innerText();
    if (!currentStatus.includes("Computer")) {
      return;
    }
    await expect(status).toContainText(/Computer \([XO]\) is thinking/);
    await page.clock.runFor(350);
  }
  throw new Error("The computer turn did not finish within three scheduled actions.");
}

test("solo Classic allows the computer to start and responds after the human", async ({ page }) => {
  const errors = await openApp(page);
  const status = page.getByRole("status");
  const board = page.getByRole("group", { name: "Game board" });

  await expect(page.getByRole("radio", { name: /two players/i })).toBeChecked();
  await page.getByRole("radio", { name: /play solo/i }).check();
  await page.getByLabel("Your alias").fill("Rin");
  await page.getByRole("radio", { name: /computer starts as x/i }).check();
  await page.getByRole("button", { name: "Start solo game" }).click();

  await expect(status).toContainText("Computer (X) is thinking.");
  await page.clock.runFor(350);
  await expect(board.getByRole("button", { name: /, X$/ })).toHaveCount(1);
  await expect(status).toContainText("Rin (O), your turn.");

  await board.getByRole("button", { name: /, empty$/ }).first().click();
  await finishComputerTurnIfBomb(page);
  await expect(board.getByRole("button", { name: /, X$/ })).toHaveCount(2);
  await expect(status).toContainText("Rin (O), your turn.");

  await page.getByRole("button", { name: "Quit match" }).click();
  await page.getByRole("button", { name: "Quit", exact: true }).click();
  await page.getByRole("button", { name: "Leaderboard" }).click();
  await expect(page.getByText("No matches have been recorded yet.")).toBeVisible();
  expect(errors).toEqual([]);
});

test("solo Classic responds when the human starts", async ({ page }) => {
  const errors = await openApp(page);
  const status = page.getByRole("status");
  const board = page.getByRole("group", { name: "Game board" });

  await page.getByRole("radio", { name: /play solo/i }).check();
  await page.getByLabel("Your alias").fill("Rin");
  await page.getByRole("button", { name: "Start solo game" }).click();
  await expect(status).toContainText("Rin (X), your turn.");

  await board.getByRole("button", { name: /, empty$/ }).first().click();
  await finishComputerTurnIfBomb(page);
  await expect(board.getByRole("button", { name: /, O$/ })).toHaveCount(1);
  await expect(status).toContainText("Rin (X), your turn.");
  expect(errors).toEqual([]);
});

test("solo Ultimate responds on the selected mini-board and leaves records untouched", async ({ page }) => {
  const errors = await openApp(page);
  const status = page.getByRole("status");
  const focusedBoard = page.getByRole("group", {
    name: "Mini-board 1 placement board",
  });

  await page.getByRole("radio", { name: /play solo/i }).check();
  await page.getByLabel("Your alias").fill("Casey");
  await page.getByRole("radio", { name: /ultimate/i }).check();
  await page.getByRole("button", { name: "Start solo game" }).click();
  await page.getByRole("button", { name: "Mini-board 1, open" }).click();
  await focusedBoard.getByRole("button", { name: "Square 5, empty" }).click();

  await finishComputerTurnIfBomb(page);
  await expect(focusedBoard.getByRole("button", { name: /, O$/ })).toHaveCount(1);
  await expect(status).toContainText("Casey (X), your turn on mini-board 1.");

  await page.getByRole("button", { name: "Quit match" }).click();
  await page.getByRole("button", { name: "Quit", exact: true }).click();
  await page.getByRole("button", { name: "Leaderboard" }).click();
  await expect(page.getByText("No matches have been recorded yet.")).toBeVisible();
  expect(errors).toEqual([]);
});

test("solo Ultimate lets the computer choose a board and start", async ({ page }) => {
  const errors = await openApp(page);
  const status = page.getByRole("status");

  await page.getByRole("radio", { name: /play solo/i }).check();
  await page.getByLabel("Your alias").fill("Casey");
  await page.getByRole("radio", { name: /computer starts as x/i }).check();
  await page.getByRole("radio", { name: /ultimate/i }).check();
  await page.getByRole("button", { name: "Start solo game" }).click();

  await finishComputerTurnIfBomb(page);
  await expect(status).toContainText("Casey (O), your turn on mini-board 1.");
  expect(errors).toEqual([]);
});
