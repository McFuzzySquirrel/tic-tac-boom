---
name: leaderboard-file-contract
description: "Validate, serialize, export and atomically import Tic Tac Boom leaderboard JSON files without corrupting player records."
---

# Skill: Leaderboard File Contract

Use this skill when implementing or reviewing the leaderboard export, the import dialog, the ledger store or a file round-trip test. The file is the only backup players have, so validation and atomic replacement are the whole job.

---

## Process

### Step 1: Read the canonical shape

Load `references/ledger-schema.md` when constructing, reviewing or debugging a leaderboard file. Confirm `schemaVersion: 1`, the `exportedAt` ISO string and the exact `aliases` entry fields before writing code.

If a stored ledger or incoming file carries a different version then reject it with a readable message; never migrate silently in v1.

**Output:** a typed parse result that mirrors the schema.

### Step 2: Validate in a fixed order

Load `references/rejection-cases.md` when adding a rule or a test. Check in this order and stop at the first failure: file size, JSON parse, version, `aliases` array, alias count, per-entry name, per-entry counters, arithmetic, duplicate names. Checking size first avoids parsing a hostile multi-megabyte payload.

If the file is valid then return entries unchanged; if invalid then return a reason that names the offending field or alias.

**Output:** `{ ok: true, entries }` or `{ ok: false, reason }`.

### Step 3: Preview before replacing

Sum `plays` and count aliases, then show both numbers in the dialog. Replace the ledger in a single store write only on explicit confirmation, and reset the file input so the same file can be chosen again. If the player cancels then leave the store untouched.

**Output:** one atomic write on confirm, zero writes otherwise.

### Step 4: Serialize and download

Build the file object with `schemaVersion`, an ISO `exportedAt` and the aliases array; trigger a download named `tic-tac-boom-leaderboard-YYYY-MM-DD.json`. Revoke the object URL after the click has been dispatched, not before. If multiple downloads are triggered in tests then inject the anchor and URL factory rather than relying on the real DOM.

**Output:** a downloaded file that parses back to the same entries.

### Step 5: Verify the round trip

Export a populated ledger, parse the captured file, compare every counter, then reset and import it. If counters differ then compare the imported entries to the export, not to the in-memory objects, because the file is the contract.

**Output:** a passing unit round-trip and one browser export-reset-import journey.

---

## Gotchas

- **Size measured in characters.** The 1 MiB limit applies to bytes; use `file.size` or `new TextEncoder().encode(text).length`, never `text.length` for multibyte names.
- **Arithmetic unchecked.** `wins + draws + losses` must equal `plays`; a file that violates it is rejected rather than repaired, or the leaderboard displays impossible rows.
- **Duplicate after case folding.** "Sam" and "sam" are one identity, so a file containing both is rejected.
- **Object URL revoked too early.** Revoking synchronously can cancel the download in some browsers; revoke on the next task after the click.
- **Display spelling lost.** Aggregating adds to the existing entry but must keep the spelling first stored, not the latest typed casing.
- **Empty file treated as corruption.** An empty aliases array is a valid file and behaves like a reset after confirmation.

---

## Validation

After changing storage, codec or dialog code, verify:

- [ ] `npm test -- src/leaderboard/io.test.ts src/leaderboard/store.test.ts src/leaderboard/model.test.ts` passes, including every rejection row.
- [ ] `npm run test:e2e -- tests/leaderboard.spec.ts` exports, resets and imports with identical counters.
- [ ] Run this self-check on an exported file: `jq '.schemaVersion, (.aliases | length)' tic-tac-boom-leaderboard-*.json` prints `1` and the expected count.
- [ ] Confirm each rejection case returns a non-empty reason and leaves storage unchanged.

If a rejection test fails, compare the input fixture against `references/rejection-cases.md` before changing production code; the fixture is usually the wrong shape.
