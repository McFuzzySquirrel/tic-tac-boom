import { expect, test, type Page } from "@playwright/test";

/**
 * Browser verification for the presentation contract: FX-FR-03 (fuse, burst,
 * FIZZLE, board lock), FX-FR-05 (mute toggle and persistence) and FX-FR-06 /
 * PRD-ACC-06 (reduced motion).
 *
 * Two committed seeds are used, both opened at the URL's ?seed= parameter and
 * both verified against the running dev build:
 * - Seed 75: X opens in the centre, then the first rolled bomb hits that
 *   centre mark. It provides the full-motion detonation and the reduced-motion
 *   hit.
 * - Seed 3: the same opening centre placement is followed by a bomb on the
 *   empty square 4, which fizzles. It provides the FIZZLE label journey.
 *
 * The dev build runs React StrictMode, which replays a reducer update against
 * the shared RNG stream, so these seeds are chosen from observed browser
 * behaviour rather than from a single-call simulation.
 *
 * All sequence timing runs on Playwright's fake clock. Nothing here waits on a
 * real timer, seeds storage, asserts colours or compares pixels.
 */
const HIT_SEED = 75;
const FIZZLE_SEED = 3;
const CENTER = 4;
const FIZZLE_TARGET = 3; // one-based square 4
const ALIAS_X = "Rin";
const ALIAS_O = "Sol";
const SETTINGS_KEY = "tictacboom.settings.v1";

function board(page: Page) {
  return page.getByRole("group", { name: "Game board" });
}

function liveStatus(page: Page) {
  return page.getByRole("status");
}

function bombStage(page: Page) {
  return page.locator("[data-bomb-phase]");
}

function square(page: Page, index: number) {
  return page.locator(`[data-square="${index}"]`);
}

function muteButton(page: Page) {
  return page.getByRole("button", { name: "Mute sound" });
}

function unmuteButton(page: Page) {
  return page.getByRole("button", { name: "Unmute sound" });
}

/** Collect page errors, console errors and failed HTTP requests for a test. */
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

async function startMatch(page: Page): Promise<void> {
  await page.getByLabel("Player 1 (X)").fill(ALIAS_X);
  await page.getByLabel("Player 2 (O)").fill(ALIAS_O);
  await page.getByRole("button", { name: "Start match" }).click();
  await expect(board(page)).toBeVisible();
  await expect(square(page, 0)).toBeFocused();
}

/**
 * Open the seeded app, then pause the fake clock after the start screen has
 * rendered so no bomb timer can resolve behind an assertion.
 */
async function openSeededMatch(page: Page, seed: number): Promise<void> {
  await page.clock.install({ time: new Date("2026-01-01T10:00:00Z") });
  await page.goto(`/?seed=${seed}`);
  await expect(page.getByRole("heading", { level: 1, name: "Tic Tac Boom" })).toBeVisible();
  await page.clock.pauseAt(new Date("2026-01-01T10:00:05Z"));
  await startMatch(page);
}

/** Place X in the centre; the engine then rolls the first bomb for O's turn. */
async function placeCentre(page: Page): Promise<void> {
  await expect(square(page, CENTER)).toHaveAttribute("data-mark", "");
  await square(page, CENTER).click();
  await expect(square(page, CENTER)).toHaveAttribute("data-mark", "X");
}

async function readSettings(page: Page): Promise<Record<string, unknown>> {
  const raw = await page.evaluate((key) => window.localStorage.getItem(key), SETTINGS_KEY);
  expect(raw, `the mute choice must persist under ${SETTINGS_KEY}`).not.toBeNull();
  return JSON.parse(raw as string) as Record<string, unknown>;
}

test("with motion allowed the board refuses placement through the 1.3s bomb sequence and accepts one after the burst", async ({
  page,
}) => {
  const browserErrors = trackBrowserErrors(page);
  await openSeededMatch(page, HIT_SEED);
  await expect(board(page)).toHaveAttribute("data-motion", "full");

  await placeCentre(page);
  const stage = bombStage(page);

  // FX-FR-03: the rolled target is highlighted for the whole fuse.
  await expect(stage).toHaveAttribute("data-bomb-phase", "fuse");
  await expect(stage).toHaveAttribute("data-bomb-target", String(CENTER));
  await expect(stage).toHaveAttribute("data-motion", "full");
  await expect(board(page)).toHaveAttribute("data-disabled", "true");
  await expect(liveStatus(page)).toContainText("The board is locked.");
  const target = stage.locator(`[data-bomb-target-square="${CENTER}"]`);
  await expect(target).toHaveClass(/bomb-sequence__cell--target/);
  await expect(target.locator('[data-bomb="mid-fuse"]')).toBeVisible();

  // Placement is refused while the fuse is burning. Keyboard input still
  // reaches the locked board (the squares are aria-disabled, not removed), so
  // this is a real attempted placement rather than a bypassed click.
  await page.keyboard.press("ArrowUp");
  await expect(square(page, 1)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(square(page, 1)).toHaveAttribute("data-mark", "");

  // FX-FR-05: mute applies during the fuse without disturbing the sequence.
  await muteButton(page).click();
  await expect(unmuteButton(page)).toHaveAttribute("aria-pressed", "true");
  await expect(stage).toHaveAttribute("data-bomb-phase", "fuse");
  await expect(square(page, CENTER)).toHaveAttribute("data-mark", "X");

  // The engine's fixed outcome lands at the 900ms burst boundary, not before.
  await page.clock.runFor(899);
  await expect(stage).toHaveAttribute("data-bomb-phase", "fuse");
  await expect(square(page, CENTER)).toHaveAttribute("data-mark", "X");
  await expect(board(page)).toHaveAttribute("data-disabled", "true");

  await page.clock.runFor(1);
  await expect(stage).toHaveAttribute("data-bomb-phase", "burst");
  await expect(page.getByText("KA-BOOM!", { exact: true })).toBeVisible();
  await expect(square(page, CENTER)).toHaveAttribute("data-mark", "");
  await expect(board(page)).toHaveAttribute("data-disabled", "true");
  await expect(stage).toHaveClass(/bomb-stage--shake/);
  await expect(stage.locator("[data-bomb-burst]")).toBeVisible();

  // The 400ms burst must finish before the board unlocks.
  await page.clock.runFor(399);
  await expect(stage).toHaveAttribute("data-bomb-phase", "burst");
  await expect(board(page)).toHaveAttribute("data-disabled", "true");

  await page.clock.runFor(1);
  await expect(stage).toHaveAttribute("data-bomb-phase", "idle");
  await expect(board(page)).not.toHaveAttribute("data-disabled", "true");
  await expect(liveStatus(page)).not.toContainText("The board is locked.");

  // A placement is accepted once the 1300ms sequence has ended.
  await square(page, 0).click();
  await expect(square(page, 0)).toHaveAttribute("data-mark", "O");

  expect(browserErrors).toEqual([]);
});

test.describe("reduced motion", () => {
  // Emulated at context level so the initial matchMedia read sees it.
  test.use({ reducedMotion: "reduce" });

  test("reduced motion telegraphs a fizzle for 250ms and keeps its FIZZLE label without shake", async ({
    page,
  }) => {
    const browserErrors = trackBrowserErrors(page);
    await openSeededMatch(page, FIZZLE_SEED);
    await expect(board(page)).toHaveAttribute("data-motion", "reduced");

    await placeCentre(page);
    const stage = bombStage(page);
    await expect(stage).toHaveAttribute("data-motion", "reduced");
    await expect(stage).toHaveAttribute("data-bomb-phase", "fuse");
    await expect(stage).toHaveAttribute("data-bomb-target", String(FIZZLE_TARGET));
    await expect(board(page)).toHaveAttribute("data-disabled", "true");

    const target = stage.locator(`[data-bomb-target-square="${FIZZLE_TARGET}"]`);
    await expect(target).toHaveClass(/bomb-sequence__cell--target/);
    await expect(target.locator('[data-bomb="mid-fuse"]')).toBeVisible();

    // PRD-ACC-06: the static telegraph is 250ms, not the full 900ms fuse.
    await page.clock.runFor(249);
    await expect(stage).toHaveAttribute("data-bomb-phase", "fuse");
    await expect(page.getByText("FIZZLE", { exact: true })).toHaveCount(0);

    await page.clock.runFor(1);
    await expect(stage).toHaveAttribute("data-bomb-phase", "fizzle");
    await expect(page.getByText("FIZZLE", { exact: true })).toBeVisible();
    // FX-FR-03: a fizzle never removes the mark it landed on.
    await expect(square(page, CENTER)).toHaveAttribute("data-mark", "X");
    await expect(target).toHaveClass(/bomb-sequence__cell--target/);
    await expect(board(page)).toHaveAttribute("data-disabled", "true");

    // FX-FR-06: no shake and no particle burst under reduced motion.
    await expect(stage).not.toHaveClass(/bomb-stage--shake/);
    await expect(stage.locator("[data-bomb-burst]")).toHaveCount(0);
    await expect(stage.locator("[data-bomb-particle]")).toHaveCount(0);

    // The label stays visible for the whole 400ms fizzle and then clears.
    await page.clock.runFor(399);
    await expect(stage).toHaveAttribute("data-bomb-phase", "fizzle");
    await expect(page.getByText("FIZZLE", { exact: true })).toBeVisible();
    await expect(board(page)).toHaveAttribute("data-disabled", "true");

    await page.clock.runFor(1);
    await expect(stage).toHaveAttribute("data-bomb-phase", "idle");
    await expect(page.getByText("FIZZLE", { exact: true })).toHaveCount(0);
    await expect(board(page)).not.toHaveAttribute("data-disabled", "true");

    await square(page, 0).click();
    await expect(square(page, 0)).toHaveAttribute("data-mark", "O");

    expect(browserErrors).toEqual([]);
  });

  test("reduced motion removes shake and particles from a detonation while keeping KA-BOOM visible", async ({
    page,
  }) => {
    const browserErrors = trackBrowserErrors(page);
    await openSeededMatch(page, HIT_SEED);
    await placeCentre(page);

    const stage = bombStage(page);
    await expect(stage).toHaveAttribute("data-bomb-phase", "fuse");
    await expect(stage).toHaveAttribute("data-bomb-target", String(CENTER));
    await expect(stage).toHaveAttribute("data-motion", "reduced");

    await page.clock.runFor(250);
    await expect(stage).toHaveAttribute("data-bomb-phase", "burst");
    await expect(page.getByText("KA-BOOM!", { exact: true })).toBeVisible();
    await expect(square(page, CENTER)).toHaveAttribute("data-mark", "");
    await expect(board(page)).toHaveAttribute("data-disabled", "true");

    // The hit is visible as a label, but every motion effect is removed.
    await expect(stage).not.toHaveClass(/bomb-stage--shake/);
    await expect(stage.locator("[data-bomb-burst]")).toHaveCount(0);
    await expect(stage.locator("[data-bomb-particle]")).toHaveCount(0);

    await page.clock.runFor(400);
    await expect(stage).toHaveAttribute("data-bomb-phase", "idle");
    await expect(board(page)).not.toHaveAttribute("data-disabled", "true");

    expect(browserErrors).toEqual([]);
  });
});

test("the mute toggle survives a reload and its accessible name reflects the stored state", async ({
  page,
}) => {
  const browserErrors = trackBrowserErrors(page);
  await page.goto(`/?seed=${FIZZLE_SEED}`);
  await expect(page.getByRole("heading", { level: 1, name: "Tic Tac Boom" })).toBeVisible();
  await startMatch(page);

  // FX-FR-05: sound starts unmuted, with a pressed state and matching name.
  await expect(muteButton(page)).toHaveAttribute("aria-pressed", "false");
  await muteButton(page).click();
  await expect(unmuteButton(page)).toHaveAttribute("aria-pressed", "true");
  expect(await readSettings(page)).toMatchObject({ muted: true });

  // The choice lives in tictacboom.settings.v1, so a reload must restore it.
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Tic Tac Boom" })).toBeVisible();
  await startMatch(page);
  await expect(unmuteButton(page)).toHaveAttribute("aria-pressed", "true");

  // Unmuting is remembered in the same way, not only the initial mute.
  await unmuteButton(page).click();
  await expect(muteButton(page)).toHaveAttribute("aria-pressed", "false");
  expect(await readSettings(page)).toMatchObject({ muted: false });

  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Tic Tac Boom" })).toBeVisible();
  await startMatch(page);
  await expect(muteButton(page)).toHaveAttribute("aria-pressed", "false");

  expect(browserErrors).toEqual([]);
});
