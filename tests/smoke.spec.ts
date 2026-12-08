import { expect, test } from "@playwright/test";

test("serves the app shell at a 390x844 viewport", async ({ page }) => {
  const remoteRequests: string[] = [];

  page.on("request", (request) => {
    const url = new URL(request.url());

    if (url.protocol.startsWith("http") && url.hostname !== "127.0.0.1" && url.hostname !== "localhost") {
      remoteRequests.push(request.url());
    }
  });

  await page.goto("/");

  await expect(page).toHaveTitle("Tic Tac Boom");
  await expect(page.getByRole("heading", { level: 1, name: "Tic Tac Boom" })).toBeVisible();
  expect(page.viewportSize()).toEqual({ width: 390, height: 844 });
  expect(remoteRequests).toEqual([]);
});
