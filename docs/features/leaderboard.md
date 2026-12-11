# Feature: Leaderboard

## Traceability

| Canonical ID | Owner / Source Link | Relationship |
|--------------|---------------------|--------------|
| US-03 | [Vision](../PRD.md#US-03) | participates |
| US-04 | [Vision](../PRD.md#US-04) | participates |
| LB-FR-01 … LB-FR-09 | This feature | owns |
| PRD-SEC-02, PRD-CON-03 | [Vision](../PRD.md#8. Security and Privacy) | constrained by |
| PRD-ACC-03, PRD-ACC-04 | [Vision](../PRD.md#9. Accessibility) | constrained by |

**PRD:** [docs/PRD.md](../PRD.md)

---

## 1. Feature Overview

**Feature Name:** Leaderboard
**ID Prefix:** LB
**Summary:** The visible record of every finished two-player match: a ranked view per alias, deletion and reset controls, and a versioned JSON file that can be exported and later imported to replace the board. Solo matches are not recorded.
**Dependencies:** Gameplay Core
**Priority:** Must

Gameplay Core owns the aggregation write path and the storage keys; this feature owns ranking, presentation, management and the file format.

---

## 2. User Stories

| ID | As a... | I want to... | So that... | Priority |
|----|---------|-------------|-----------|----------|
| LB-US-01 | competitive duo | see who leads by wins and win rate | the rivalry has a scoreboard | Must |
| LB-US-02 | host with a phone | remove a mistyped alias or clear the board | the record stays clean | Must |
| LB-US-03 | player | save the board to a file and restore it later | records survive a cleared browser | Must |
| LB-US-04 | player | preview what an imported file contains | I do not overwrite the board by accident | Must |

---

## 3. Functional Requirements

```forge-requirement
{"id":"LB-FR-01","kind":"requirement","text":"Show one row per alias with rank, alias, plays, wins, draws, losses, blown up, bombs survived and win rate, plus a totals-free empty state reading that no matches have been recorded yet."}
```

```forge-requirement
{"id":"LB-FR-02","kind":"requirement","text":"Order rows by wins descending, then win rate descending, then alias ascending with a case-insensitive comparison. Win rate is wins divided by plays, rendered as a percentage with one decimal place, and is 0% when plays is 0. Ranks run 1..n in that order."}
```

```forge-requirement
{"id":"LB-FR-03","kind":"requirement","text":"Export the whole ledger, including aliases with zero wins, as one JSON LeaderboardFile with schemaVersion 1, an ISO-8601 exportedAt and the aliases array. Trigger a browser download named tic-tac-boom-leaderboard-YYYY-MM-DD.json and revoke the object URL afterwards."}
```

```forge-requirement
{"id":"LB-FR-04","kind":"requirement","text":"Import a chosen file by validating it first, then showing a preview of the alias count and total recorded plays. Replace the current board only when the player confirms, as one atomic write; cancelling or an invalid file leaves the stored ledger unchanged."}
```

```forge-requirement
{"id":"LB-FR-05","kind":"requirement","text":"Reject imports larger than 1 MiB, malformed JSON, schemaVersion other than 1, more than 500 aliases, duplicate names after case folding, names outside 1-16 allowed characters, non-integer or negative counters, and any entry where wins plus draws plus losses differs from plays. Report a readable reason and keep the current board."}
```

```forge-requirement
{"id":"LB-FR-06","kind":"requirement","text":"Allow deleting a single alias after a confirmation naming it, and resetting the whole board after a separate confirmation. Reset removes every alias aggregate and both remembered alias slots but leaves the mute setting untouched."}
```

```forge-requirement
{"id":"LB-FR-07","kind":"requirement","text":"Define aggregation for a completed match: both aliases gain one play; the winner gains a win and the loser a loss, or both gain a draw; each removed own mark adds one blownUp to its owner and one bombsSurvived to the opponent; each fizzle adds one bombsSurvived to both. No other counter changes."}
```

```forge-requirement
{"id":"LB-FR-08","kind":"requirement","text":"Reach the leaderboard from the start screen and the end screen only; while a match is in progress no control navigates to it, so an active match cannot be abandoned through the leaderboard."}
```

```forge-requirement
{"id":"LB-FR-09","kind":"requirement","text":"Persist the ledger across reloads in this browser and keep no per-match history. Unreadable stored data, a missing aliases array or an unsupported stored schemaVersion starts an empty ledger with a non-blocking notice rather than an error."}
```

| ID | Priority |
|----|----------|
| LB-FR-01 | Must |
| LB-FR-02 | Must |
| LB-FR-03 | Must |
| LB-FR-04 | Must |
| LB-FR-05 | Must |
| LB-FR-06 | Must |
| LB-FR-07 | Must |
| LB-FR-08 | Must |
| LB-FR-09 | Must |

---

## 4. UI / Interaction Design

**Entry points.** A Leaderboard button on the start screen beneath Start match, and a Leaderboard button on the end screen beside Rematch. Both switch the App view; a Back control returns to the start screen. No entry exists inside an active match.

**Table (viewport 640px and wider).** Columns: rank, alias, plays, W, D, L, blown up, survived, win rate. The leading row is visually emphasised with a crown mark, not colour alone. Numeric columns are right-aligned; the alias column is left-aligned and truncates with a title attribute rather than wrapping the table.

**Cards (narrower than 640px).** Each alias becomes a stacked card: rank and alias on the first line, wins-draws-losses and win rate on the second, blown up and survived on the third, and the delete control at the end. No horizontal scrolling is required.

**Controls.** Export, Import, and Reset leaderboard sit in one row above the list; on phones they wrap into two rows and keep 44px targets. Delete appears per row and opens a confirmation naming the alias. Reset opens a separate confirmation stating that all records and remembered names are removed. Focus is trapped in each confirmation and returns to the invoking control on cancel.

**Import dialog.** After a file is chosen, either an inline error with the reason or a preview: "Replace the current board with N aliases and P recorded plays?" plus Replace board and Cancel. Replace is destructive-styled; Cancel is the default focus. On success the dialog closes and the list refreshes; the file input resets so the same file can be chosen again.

**Empty state.** A short message and a Back to game button; Export remains available and produces a valid file with an empty aliases array.

---

## 5. Implementation Tasks

### Phase 1: Ledger Model and Screen

```forge-task
{
  "id": "LB-1",
  "title": "Implement leaderboard ranking and derived rows",
  "description": "Implement pure functions over LedgerEntry arrays: compute win rate as a 0-100 percentage with one decimal and 0 for zero plays, rank by wins descending then win rate descending then case-insensitive alias ascending, assign ranks 1..n, sum total plays for import previews, and format the percentage for display. Keep the module free of React and storage. Do not implement persistence, file parsing or UI.",
  "ownerAgent": "data-engineer",
  "dependencies": ["GAME-5"],
  "expectedOutputs": ["src/leaderboard/model.ts", "src/leaderboard/model.test.ts"],
  "validationCommands": ["npm test -- src/leaderboard/model.test.ts", "npm run typecheck"],
  "contract": {
    "version": 2,
    "kind": "implementation",
    "requirements": [],
    "requirementRefs": ["docs/features/leaderboard.md#LB-FR-02"],
    "acceptanceCriteria": [
      "Ordering prefers more wins, then a higher win rate, then a case-insensitive name comparison",
      "A zero-play alias reports 0% and does not divide by zero",
      "Ranks are contiguous from 1 and follow the sorted order",
      "Percentage formatting keeps one decimal place and total plays sums every entry"
    ],
    "constraints": ["No mutation of the input array", "No React or local storage imports"],
    "constraintRefs": [],
    "references": ["docs/PRD.md#6.3 Key Interfaces"]
  }
}
```

```forge-task
{
  "id": "LB-2",
  "title": "Build the leaderboard screen and management controls",
  "description": "Build the leaderboard view: responsive table above 640px and stacked cards below it, ranked rows from the ledger store, empty state, Back control, per-alias delete with a naming confirmation, and reset-all with a separate confirmation that also clears alias slots. Wire it into the App view switch from the start and end screens while keeping it unreachable during a match. Use colour plus a crown mark for the leader, meet 4.5:1 contrast and 44px targets, and keep dialogs keyboard-contained. Do not implement export, import or ranking logic.",
  "ownerAgent": "ui-engineer",
  "dependencies": ["LB-1"],
  "expectedOutputs": ["src/ui/LeaderboardScreen.tsx", "src/ui/LeaderboardScreen.test.tsx", "src/App.tsx"],
  "validationCommands": ["npm test -- src/ui/LeaderboardScreen.test.tsx", "npm run typecheck"],
  "contract": {
    "version": 2,
    "kind": "implementation",
    "requirements": [],
    "requirementRefs": ["docs/features/leaderboard.md#LB-FR-01", "docs/features/leaderboard.md#LB-FR-06", "docs/features/leaderboard.md#LB-FR-08", "docs/PRD.md#PRD-ACC-03", "docs/PRD.md#PRD-ACC-04"],
    "acceptanceCriteria": [
      "Rows render every counter and the formatted win rate in the ranked order",
      "An empty ledger shows the empty-state message and a working Back control",
      "Deleting an alias requires confirmation naming it; confirming removes only that row and cancelling changes nothing",
      "Reset requires its own confirmation and removes all rows and both alias slots while leaving the mute setting intact",
      "The leaderboard is reachable from start and end screens and no control offers it while a match is unfinished",
      "The leaderboard layout at 390x844 shows cards with no horizontal scroll"
    ],
    "constraints": ["Read through the store API rather than local storage directly", "Delete and reset confirmations are separate dialogs with distinct wording"],
    "constraintRefs": [],
    "references": ["docs/features/leaderboard.md#4. UI / Interaction Design"]
  }
}
```

### Phase 2: Files

```forge-task
{
  "id": "LB-3",
  "title": "Implement leaderboard export and import parsing",
  "description": "Implement the file codec: serialize the full ledger as a LeaderboardFile with schemaVersion 1 and an ISO exportedAt, create an object URL and trigger a dated download before revoking it, and parse an incoming File or text into validated entries. Enforce LB-FR-05 limits and the name and counter rules, ignore unknown fields, and return a typed success or a human-readable rejection reason without touching storage. Do not build dialog UI or write to the store.",
  "ownerAgent": "data-engineer",
  "dependencies": ["LB-1"],
  "expectedOutputs": ["src/leaderboard/io.ts", "src/leaderboard/io.test.ts"],
  "validationCommands": ["npm test -- src/leaderboard/io.test.ts", "npm run typecheck"],
  "contract": {
    "version": 2,
    "kind": "implementation",
    "requirements": [],
    "requirementRefs": ["docs/features/leaderboard.md#LB-FR-03", "docs/features/leaderboard.md#LB-FR-05", "docs/PRD.md#PRD-SEC-02"],
    "acceptanceCriteria": [
      "A serialized ledger parses back to identical entries and carries schemaVersion 1 and an ISO exportedAt",
      "Downloads use the name tic-tac-boom-leaderboard-YYYY-MM-DD.json and revoke the object URL after the click",
      "Each rejection case in LB-FR-05 is covered by a test, including a file just over 1 MiB and duplicate names differing only by case",
      "Unknown top-level and entry fields are ignored while required fields are enforced",
      "Rejection returns a readable reason and performs no storage write"
    ],
    "constraints": ["Treat parsed content as data only; never evaluate it", "No DOM download in unit tests: inject the anchor and URL factory"],
    "constraintRefs": ["docs/PRD.md#PRD-CON-03"],
    "references": ["docs/PRD.md#6.3 Key Interfaces"]
  }
}
```

```forge-task
{
  "id": "LB-4",
  "title": "Add the import preview and replace flow",
  "description": "Add an import dialog to the leaderboard screen: choose a file, parse it through the codec, show an inline rejection reason on failure, or show alias count and total plays on success. Replace the ledger in one store write only on explicit confirmation, close and refresh on success, reset the input for a repeat selection, trap focus, and return focus to the Import control on cancel. Do not reimplement parsing or ranking.",
  "ownerAgent": "ui-engineer",
  "dependencies": ["LB-3", "LB-2"],
  "expectedOutputs": ["src/ui/ImportDialog.tsx", "src/ui/ImportDialog.test.tsx", "src/ui/LeaderboardScreen.tsx"],
  "validationCommands": ["npm test -- src/ui/ImportDialog.test.tsx", "npm run typecheck"],
  "contract": {
    "version": 2,
    "kind": "implementation",
    "requirements": [],
    "requirementRefs": ["docs/features/leaderboard.md#LB-FR-04", "docs/features/leaderboard.md#LB-FR-05", "docs/PRD.md#PRD-ACC-02", "docs/PRD.md#PRD-SEC-02"],
    "acceptanceCriteria": [
      "A valid file shows the alias count and summed plays before any write happens",
      "Confirming performs exactly one replacement write; cancelling performs none",
      "An invalid file shows the codec reason, keeps the dialog open and leaves the board untouched",
      "Focus moves into the dialog, Replace is not the default action, and cancel returns focus to Import",
      "Selecting the same file twice works because the input resets after each attempt"
    ],
    "constraints": ["Import replacement is atomic: either every alias is replaced or none", "The dialog never parses JSON itself"],
    "constraintRefs": [],
    "references": ["docs/features/leaderboard.md#4. UI / Interaction Design"]
  }
}
```

### Phase 3: End-to-End Verification

```forge-task
{
  "id": "LB-5",
  "title": "Verify the leaderboard file journey in a browser",
  "description": "Add a Playwright journey that completes two seeded matches on one device, opens the leaderboard, and asserts ranking and counters. Delete one alias through its confirmation, export the file and capture the download, reset the board, then import the captured file and assert every alias and counter is restored. Finally upload an invalid file and assert the readable error with no board change. Do not test visual styling or sound here.",
  "ownerAgent": "qa-engineer",
  "dependencies": ["LB-4", "GAME-6"],
  "expectedOutputs": ["tests/leaderboard.spec.ts"],
  "validationCommands": ["npx playwright install chromium", "npm run test:e2e -- tests/leaderboard.spec.ts"],
  "contract": {
    "version": 2,
    "kind": "implementation",
    "requirements": [],
    "requirementRefs": ["docs/features/leaderboard.md#LB-FR-03", "docs/features/leaderboard.md#LB-FR-04", "docs/features/leaderboard.md#LB-FR-06", "docs/features/leaderboard.md#LB-FR-01"],
    "acceptanceCriteria": [
      "Two completed matches produce the expected ranked rows with both aliases and correct counters",
      "Deleting one alias removes only that row after its confirmation",
      "The download filename matches the dated pattern and the file parses with schemaVersion 1",
      "After reset the board is empty, and importing the captured file restores the exact entries including the deleted alias being absent",
      "An invalid upload shows a reason and leaves the visible board unchanged"
    ],
    "constraints": ["Drive the app through the UI, not by writing local storage directly", "Use the seeded match parameter so matches are reproducible"],
    "constraintRefs": [],
    "references": ["docs/features/leaderboard.md#4. UI / Interaction Design"]
  }
}
```

---

## 6. Testing Strategy

| Level | Scope | Approach |
|-------|-------|----------|
| Unit | ranking, win rate, serialization, every rejection rule | Vitest pure-function tables, including boundary sizes |
| Component | table and card rendering, delete and reset confirmations, import preview | Testing Library with a fake store and a File built in the test |
| End-to-end | two matches, delete, export download, reset, import, invalid file | Playwright with captured downloads and uploaded buffers |

Key test scenarios:

1. Ranking ties fall through wins, win rate and then case-insensitive name.
2. A 1 MiB-plus file and a 501-alias file are both rejected before any write.
3. Import preview counts distinct aliases and sums plays.
4. Reset clears aliases and slots but not the mute setting.
5. Export → reset → import returns an identical ledger.

---

## 7. Acceptance Criteria

1. The leaderboard lists every alias with all counters and a correctly ranked order.
2. Delete and reset are each guarded by their own confirmation.
3. Export produces a schemaVersion 1 file named with the export date.
4. Import validates, previews and replaces only after confirmation.
5. An invalid import never alters the stored ledger.

---

## 8. Open Questions

| # | Question | Default Assumption |
|---|----------|--------------------|
| 1 | Should the export preserve row order? | No; sorting is derived on load, so file order carries no meaning |
| 2 | Can an empty file replace a populated board? | Yes, after the preview shows 0 aliases; it is equivalent to a reset |
| 3 | Are zero-play aliases possible? | Only via a hand-edited file; they are valid and render at 0% |
| 4 | Does deleting an alias affect remembered slots? | Yes, a deleted name is cleared from its slot on the next start screen if still present |
