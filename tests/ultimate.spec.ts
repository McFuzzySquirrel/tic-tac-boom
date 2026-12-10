import { expect, test, type Page } from "@playwright/test";

const SEED = 19;
const ALIAS_X = "Rin";
const ALIAS_O = "Sol";
const CLOCK_START = new Date("2026-01-01T10:00:00Z");

function trackBrowserErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(message.text());
    }
  });
  page.on("requestfailed", (request) => {
    errors.push(`Request failed: ${request.url()}`);
  });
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

async function place(page: Page, boardNumber: number, squareNumber: number) {
  const board = page.getByRole("group", {
    name: `Mini-board ${boardNumber} placement board`,
  });
  const square = board.getByRole("button", {
    name: `Square ${squareNumber}, empty`,
  });
  await expect(square).toBeVisible();
  await square.click();
}

test("Ultimate mode completes one mini-board before choosing another and confines bombs", async ({ page }) => {
  const errors = await openApp(page);

  await expect(page.getByRole("radio", { name: /classic/i })).toBeChecked();
  await page.getByRole("radio", { name: /ultimate/i }).check();
  await page.getByLabel("Player 1 (X)").fill(ALIAS_X);
  await page.getByLabel("Player 2 (O)").fill(ALIAS_O);
  await page.getByRole("button", { name: "Start match" }).click();
  await expect(page.getByText("Ultimate mode")).toBeVisible();

  await page.getByRole("button", { name: "Mini-board 1, open" }).click();
  await place(page, 1, 3);
  await expect(page.getByRole("status")).toContainText(`${ALIAS_O} (O)`);
  await expect(page.getByRole("status")).toContainText("mini-board 1");
  await expect(
    page.getByRole("group", { name: "Mini-board 1 placement board" })
      .getByRole("button", { name: "Square 3, X" }),
  ).toBeVisible();

  await place(page, 1, 4);
  await place(page, 1, 2);
  await place(page, 1, 5);
  await place(page, 1, 1);
  await expect(page.getByRole("button", { name: "Mini-board 1, claimed by X" })).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Mini-board 1, claimed by X" })
      .locator('[data-mark-symbol="X"]'),
  ).toBeVisible();
  await expect(page.getByRole("status")).toContainText("choose an open mini-board");

  // Seed 19 misses five turn rolls, then detonates on the following turn.
  await page.getByRole("button", { name: "Mini-board 6, open" }).click();
  await place(page, 6, 1);
  await expect(page.getByRole("status")).toContainText(
    "bomb incoming on mini-board 6, square 8",
  );
  const sequence = page.locator('[data-bomb-phase="fuse"]');
  await expect(sequence).toHaveAttribute("data-bomb-target", "7");
  const selectedBoard = page.getByRole("group", {
    name: "Mini-board 6 placement board",
  });
  await expect(
    selectedBoard,
  ).toBeVisible();
  await expect(selectedBoard).toHaveAttribute("aria-disabled", "true");

  await page.clock.runFor(899);
  await expect(page.locator('[data-bomb-phase="fuse"]')).toBeVisible();
  await expect(selectedBoard.getByRole("button", { name: "Square 8, empty" })).toBeVisible();
  await page.clock.runFor(1);
  await expect(page.locator('[data-bomb-phase="fizzle"]')).toBeVisible();
  await expect(page.getByText("FIZZLE", { exact: true })).toBeVisible();
  await expect(page.getByRole("status")).toContainText(
    "Bomb fizzled on mini-board 6, square 8",
  );
  await page.clock.runFor(400);
  await expect(selectedBoard).not.toHaveAttribute("aria-disabled", "true");
  expect(errors).toEqual([]);
});
