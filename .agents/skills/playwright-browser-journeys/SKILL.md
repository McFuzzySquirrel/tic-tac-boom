---
name: playwright-browser-journeys
description: "Write stable Playwright journeys for Tic Tac Boom using seeded matches, fake clock control, download capture, file upload and reduced-motion emulation."
---

# Skill: Playwright Browser Journeys

Use this skill when writing or fixing the end-to-end specs under `tests/`. Tic Tac Boom has timed bomb sequences, a file download and a file upload, so ordinary waits and DOM seeding produce flaky or dishonest passes.

---

## Process

### Step 1: Seed the match through the URL

Open the app with `?seed=<integer>` chosen from a fixed list, and record the seed in the spec. If a test needs a detonation then pick a seed verified to produce one; if it needs a quiet match then pick a seed whose first turns miss. Never seed local storage directly, because that bypasses the recording path the test is meant to prove.

**Output:** a constant seed and a helper that opens the app at the right viewport.

### Step 2: Install the fake clock before the roll

Use Playwright's clock API to install time before the first turn that can detonate, then advance to just before and just past the 900ms boundary. If the clock is installed after a timer was scheduled, then that timer runs on real time and the boundary assertion becomes meaningless.

**Output:** explicit `clock.runFor` calls around the fuse and burst.

### Step 3: Capture the download

Load `references/playwright-recipes.md` when implementing download capture, uploads or reduced-motion emulation. Wait for the `download` event before triggering navigation, read `suggestedFilename()`, and save it to a temporary path. If the test only asserts that a click happened then it has not proved the file.

**Output:** a parsed download whose `schemaVersion` and entry counters are asserted.

### Step 4: Upload through the dialog

Choose the Import control, then `setInputFiles` with a buffer and an explicit name, because the dialog resets its input between attempts. Assert the preview counts, confirm, and compare the visible rows to the downloaded entries.

**Output:** an import that restores the exact ledger.

### Step 5: Emulate reduced motion before navigation

Set `reducedMotion: "reduce"` in the browser context or call `emulateMedia` before `goto`, then assert `data-motion="reduced"`, the 250ms telegraph and the absence of the shake class. If the emulation is applied after load then the initial matchMedia read has already happened.

**Output:** a reduced-motion journey with observable state assertions.

### Step 6: Assert through roles and report honestly

Use accessible names, labels and stable data attributes; never assert colours or pixels. Capture console errors and failed requests and fail the journey on either. If a spec selects zero tests then treat it as a failure, not a pass. By default collect console errors and failed requests in every test; otherwise attach a trace when a failure needs deeper diagnosis.

**Output:** a spec with named tests, deterministic timing and an honest summary.

---

## Gotchas

- **Fixed sleeps.** `waitForTimeout(1000)` passes locally and flakes in CI; advance the fake clock instead.
- **Download listener installed late.** Start waiting for `download` before clicking Export, or the event is missed.
- **Upload without a name.** `setInputFiles` with only a buffer can produce an unnamed file the dialog rejects; pass `{ name, mimeType, buffer }`.
- **Reduced motion after `goto`.** Initial media queries already resolved; emulate before navigation.
- **Storage shortcuts.** Writing the ledger key directly proves the UI can read storage, not that the game records matches.
- **Zero-test success.** A spec filtered to a name that no longer exists exits green; assert the executed test count or inspect the report.

---

## Validation

After adding or changing a journey, verify:

- [ ] `npx playwright install chromium` has run in this environment.
- [ ] `npm run test:e2e -- tests/<spec>.spec.ts` reports the expected number of passing tests with none skipped.
- [ ] Repeat the spec three times locally; all three runs produce the same assertions and no retries.
- [ ] Self-check the report or trace for console errors and failed requests, not only a green exit code.

If a run is flaky, remove real waits and confirm every timer is under clock control before widening timeouts.
