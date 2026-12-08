# Playwright recipes

> Load when implementing clock control, downloads, uploads or media emulation.

## Clock

```ts
await page.clock.install();
await page.getByRole("button", { name: "Start match" }).click();
await page.clock.runFor(899);
await expect(page.getByText("KA-BOOM")).toHaveCount(0);
await page.clock.runFor(1);
await expect(page.getByText("KA-BOOM")).toBeVisible();
```

## Download

```ts
const downloadPromise = page.waitForEvent("download");
await page.getByRole("button", { name: "Export" }).click();
const download = await downloadPromise;
expect(download.suggestedFilename()).toMatch(/^tic-tac-boom-leaderboard-\d{4}-\d{2}-\d{2}\.json$/);
const path = await download.path();
const file = JSON.parse(readFileSync(path!, "utf8"));
expect(file.schemaVersion).toBe(1);
```

## Upload

```ts
await page.getByRole("button", { name: "Import" }).click();
await page.getByLabel("Leaderboard file").setInputFiles({
  name: "board.json",
  mimeType: "application/json",
  buffer: Buffer.from(JSON.stringify(payload)),
});
await expect(page.getByText(/Replace the current board with/)).toBeVisible();
```

## Reduced motion

```ts
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
const page = await context.newPage();
await page.goto("/?seed=7");
await expect(page.locator("[data-motion]")).toHaveAttribute("data-motion", "reduced");
```

## Failure evidence

Record `page.on("console")` and `page.on("requestfailed")` into arrays and assert both empty at the end of each test. Attach a trace only on failure to keep artifacts small.
