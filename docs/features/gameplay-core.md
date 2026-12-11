# Feature: Gameplay Core

## Traceability

| Canonical ID | Owner / Source Link | Relationship |
|--------------|---------------------|--------------|
| US-01 | [Vision](../PRD.md#US-01) | participates |
| US-02 | [Vision](../PRD.md#US-02) | participates |
| GAME-FR-01 … GAME-FR-09 | This feature | owns |
| PRD-ACC-01, PRD-ACC-02, PRD-ACC-04 | [Vision](../PRD.md#9. Accessibility) | constrained by |
| PRD-SEC-01 | [Vision](../PRD.md#8. Security and Privacy) | constrained by |

**PRD:** [docs/PRD.md](../PRD.md)

---

## 1. Feature Overview

**Feature Name:** Gameplay Core
**ID Prefix:** GAME
**Summary:** Everything needed to play one match: alias entry, the 3x3 board, alternating turns, the bomb roll and its resolution, win and draw detection, the end screen, quitting, and writing the finished result to the local ledger.
**Dependencies:** None
**Priority:** Must

The feature ends at a recorded result. Ranking, file export and leaderboard management belong to the Leaderboard feature; theme, animation and audio belong to Presentation.

---

## 2. User Stories

| ID | As a... | I want to... | So that... | Priority |
|----|---------|-------------|-----------|----------|
| GAME-US-01 | couch player | type two aliases and start immediately | the first turn is seconds away | Must |
| GAME-US-02 | couch player | see whose turn it is and place my mark | I never lose track of the round | Must |
| GAME-US-03 | couch player | watch a bomb take a square | the twist is self-evident in play | Must |
| GAME-US-04 | couch player | see who won and start a rematch | the rivalry continues without re-entering names | Must |
| GAME-US-05 | host with a phone | quit an unfinished match without polluting the record | abandoned games never count | Must |

---

## 3. Functional Requirements

```forge-requirement
{"id":"GAME-FR-01","kind":"requirement","text":"Present a 3x3 board addressed 0-8 in row-major order. X always takes the first turn and marks alternate; a mark may be placed only on an empty in-range square, and a placed mark never moves except when removed by a bomb."}
```

```forge-requirement
{"id":"GAME-FR-02","kind":"requirement","text":"Detect a win on any of the eight rows, columns and diagonals, and a draw when all nine squares hold marks with no line. Evaluate after every placement, end the match at once, and accept no further placement or bomb for that match."}
```

```forge-requirement
{"id":"GAME-FR-03","kind":"requirement","text":"At the start of every turn after the match's first placement, roll exactly once for a bomb with probability 0.25 taken from a single exported constant. The first placement of a match is always bomb-free."}
```

```forge-requirement
{"id":"GAME-FR-04","kind":"requirement","text":"On a successful roll choose one of the nine squares uniformly, including empty ones. If it holds a mark, remove exactly that mark and report a hit; if empty, remove nothing and report a fizzle. Return the square and outcome to the caller."}
```

```forge-requirement
{"id":"GAME-FR-05","kind":"requirement","text":"Order each turn as roll, bomb resolution, placement, win/draw check. Fix the bomb target and outcome at roll time, apply the removal only when resolution is committed, and reject placements while a bomb is pending. A completed line is checked before the next turn's roll, so no bomb can undo a win."}
```

```forge-requirement
{"id":"GAME-FR-06","kind":"requirement","text":"For two-player matches require two aliases: 1-16 characters after trimming, limited to Unicode letters, digits, space, hyphen and underscore, distinct when compared case-insensitively. Remember the last alias used in each mark slot, prefill them next time, and allow editing or swapping them on the start screen. Rematch reuses both aliases with a fresh board and X starting. Solo setup follows the Solo Play feature."}
```

```forge-requirement
{"id":"GAME-FR-07","kind":"requirement","text":"Record a two-player match exactly once, only when it ends in a win or draw, applying the per-alias aggregates defined by LB-FR-07. Abandoned matches and solo matches produce no record. A storage failure must never block play; show a dismissible notice that records are not being saved."}
```

```forge-requirement
{"id":"GAME-FR-08","kind":"requirement","text":"Show both aliases with their marks at all times during a match, highlight the active player, and announce the active alias and mark through a polite live region on every turn change."}
```

```forge-requirement
{"id":"GAME-FR-09","kind":"requirement","text":"Use Math.random in production and a seeded pseudo-random generator only when the URL contains a valid integer seed parameter; expose no in-game control for the seed."}
```

| ID | Priority |
|----|----------|
| GAME-FR-01 | Must |
| GAME-FR-02 | Must |
| GAME-FR-03 | Must |
| GAME-FR-04 | Must |
| GAME-FR-05 | Must |
| GAME-FR-06 | Must |
| GAME-FR-07 | Must |
| GAME-FR-08 | Must |
| GAME-FR-09 | Must |

---

## 4. UI / Interaction Design

**Start screen.** Title, two alias fields labelled Player 1 (X) and Player 2 (O), a Start match button disabled until both names pass GAME-FR-06, a way into the leaderboard, and a short rules line: bombs land at the start of a turn after the first move. Fields arrive prefilled from remembered slots; editing a field never rewrites history.

**Match screen.** Header with two alias badges (mark plus name), the active one visibly emphasised, and a live-region status line. The board occupies the width of a phone column, capped at 420px, with square cells via aspect ratio. Below it: a mute toggle placeholder supplied by Presentation and a Quit match button. The board is the only placement surface.

**Keyboard.** The board is one tab stop. Arrow keys move a roving focus across rows and columns without wrapping beyond the edge; Enter or Space places on the focused empty square; `aria-disabled` is set on occupied squares and a pressed key on them is ignored. Focus returns to the board after each placement.

**Bomb phase.** While a bomb is pending the board is non-interactive and the status line reads that a bomb is incoming. Presentation owns how that looks and sounds; this feature owns the locked input and the resolved board state.

**End screen.** Announces the winner by alias or a draw, shows how many detonations occurred, and offers Rematch, Change players, and Leaderboard. Rematch begins immediately with the same names; Change players returns to the start screen with the slots prefilled.

**Quit.** A modal asks "Quit this match? It won't be recorded." with Quit and Keep playing; Escape and the background both cancel. Confirming returns to the start screen and discards state.

**Layout.** Portrait-first: a single column, board first, controls beneath. On wide viewports the same column stays centred rather than stretching.

---

## 5. Implementation Tasks

### Phase 1: Foundation

```forge-task
{
  "id": "GAME-1",
  "title": "Scaffold the React application and test harness",
  "description": "Scaffold the Vite 8 + React 19 + TypeScript 7 single-page app with the versions pinned in PRD-CON-01, a Vitest/jsdom setup, a Playwright Chromium configuration that serves the app with npm run dev at a 390x844 viewport, and a placeholder composition root rendering the product title. Add npm scripts dev, build, preview, typecheck, test and test:e2e. Keep runtime dependencies to react and react-dom and load no remote fonts or assets. Do not implement board rules, screens, styling or storage.",
  "ownerAgent": "ui-engineer",
  "dependencies": [],
  "expectedOutputs": ["package.json", "package-lock.json", ".gitignore", "index.html", "vite.config.ts", "tsconfig.json", "tsconfig.node.json", "playwright.config.ts", "src/main.tsx", "src/App.tsx", "src/App.test.tsx", "src/test/setup.ts", "tests/smoke.spec.ts"],
  "validationCommands": ["npm test -- src/App.test.tsx", "npm run typecheck", "npm run build", "npx playwright install chromium", "npm run test:e2e -- tests/smoke.spec.ts"],
  "contract": {
    "version": 2,
    "kind": "implementation",
    "requirements": [],
    "requirementRefs": ["docs/PRD.md#PRD-NFR-02", "docs/PRD.md#PRD-SEC-01"],
    "acceptanceCriteria": [
      "Vitest renders the placeholder App and asserts the product title is visible",
      "npm run typecheck and npm run build complete without errors",
      "The Playwright smoke test loads the served page at 390x844 and finds the title",
      "index.html and bundled sources reference no remote URL for fonts, scripts, images or analytics"
    ],
    "constraints": ["No CSS framework, router or state-management library", "Playwright targets Chromium only"],
    "constraintRefs": ["docs/PRD.md#PRD-CON-01", "docs/PRD.md#PRD-CON-02"],
    "references": ["docs/features/gameplay-core.md#6. Testing Strategy"]
  }
}
```

```forge-task
{
  "id": "GAME-2",
  "title": "Implement board and bomb rules",
  "description": "Implement the pure rules engine: board creation, placement that rejects occupied, out-of-range or non-integer squares, detection of the eight winning lines, draw detection on a full board, uniform selection of one of nine detonation squares, and a detonation outcome of hit with the removed mark or fizzle on an empty square. Add an RNG module returning Math.random by default and a seeded sequence when a seed is requested. Keep every module free of React, DOM and storage access, and do not implement turn sequencing or recording.",
  "ownerAgent": "game-engineer",
  "dependencies": ["GAME-1"],
  "expectedOutputs": ["src/game/board.ts", "src/game/bomb.ts", "src/game/rng.ts", "src/game/board.test.ts", "src/game/bomb.test.ts", "src/game/rng.test.ts"],
  "validationCommands": ["npm test -- src/game/board.test.ts src/game/bomb.test.ts src/game/rng.test.ts", "npm run typecheck"],
  "contract": {
    "version": 2,
    "kind": "implementation",
    "requirements": [],
    "requirementRefs": ["docs/features/gameplay-core.md#GAME-FR-01", "docs/features/gameplay-core.md#GAME-FR-02", "docs/features/gameplay-core.md#GAME-FR-04", "docs/features/gameplay-core.md#GAME-FR-09"],
    "acceptanceCriteria": [
      "Tests cover all eight winning lines, a near-win that is not a win, and a full-board draw",
      "Placement rejects an occupied square, an index below 0 or above 8, and a fractional index without mutating the board",
      "With a stubbed RNG at each boundary, selection maps uniformly across indices 0-8 and never lands outside them",
      "Detonation returns a hit with the removed mark on an occupied square and a fizzle with no board change on an empty one",
      "The same seed produces the same sequence and different seeds do not produce an identical first ten values"
    ],
    "constraints": ["No React imports and no local storage in src/game", "Bomb chance is read from one exported constant, not hard-coded per call site"],
    "constraintRefs": [],
    "references": ["docs/PRD.md#6.3 Key Interfaces"]
  }
}
```

### Phase 2: Playable match

```forge-task
{
  "id": "GAME-3",
  "title": "Implement the match state machine",
  "description": "Implement a framework-free match state machine over the board rules: first placement bomb-free, then each turn a bomb roll with the shared 0.25 constant and an injected RNG; a pending bomb fixes its square and outcome, blocks placement, and applies its effect on commit; win or draw is evaluated immediately after each placement; the finished state rejects every further action. Produce a MatchResult carrying the outcome, every detonation, and per-player blownUp and survived counters. Quit returns no result. Do not build UI or touch local storage.",
  "ownerAgent": "game-engineer",
  "dependencies": ["GAME-2"],
  "expectedOutputs": ["src/game/match.ts", "src/game/match.test.ts"],
  "validationCommands": ["npm test -- src/game/match.test.ts", "npm run typecheck"],
  "contract": {
    "version": 2,
    "kind": "implementation",
    "requirements": [],
    "requirementRefs": ["docs/features/gameplay-core.md#GAME-FR-02", "docs/features/gameplay-core.md#GAME-FR-03", "docs/features/gameplay-core.md#GAME-FR-05", "docs/features/gameplay-core.md#GAME-FR-07"],
    "acceptanceCriteria": [
      "With a forced 1.0 RNG the first turn produces no bomb and the second turn does; with 0.0 no quarter-probability roll ever detonates",
      "A pending bomb rejects a placement; committing it applies the documented hit or fizzle exactly once",
      "A placement completing a line finishes the match and any later bomb request is refused, proving a win cannot be cancelled",
      "Bomb counters match the glossary across a hit, a fizzle, and a sequence where both players are hit",
      "Quit produces no MatchResult and leaves no finished match behind"
    ],
    "constraints": ["The state machine receives its RNG through a parameter so tests never depend on Math.random", "No timers, promises or animation delays inside the rules layer"],
    "constraintRefs": [],
    "references": ["docs/PRD.md#6.5 Randomness"]
  }
}
```

```forge-task
{
  "id": "GAME-4",
  "title": "Build the start and match screens",
  "description": "Build the start screen and match screen with the App view switch: alias validation per GAME-FR-06, remembered-name prefill through a prop, board with roving keyboard focus and Enter/Space placement, active-player header with live-region status, pending-bomb input lock, end screen with winner or draw plus detonation count, rematch and change-players actions, and a quit confirmation modal that discards the match. Apply 44px minimum targets and the portrait-first single-column layout. Do not add leaderboard screens, storage calls, motion or audio.",
  "ownerAgent": "ui-engineer",
  "dependencies": ["GAME-3"],
  "expectedOutputs": ["src/ui/StartScreen.tsx", "src/ui/MatchScreen.tsx", "src/ui/Board.tsx", "src/ui/StartScreen.test.tsx", "src/ui/MatchScreen.test.tsx", "src/App.tsx"],
  "validationCommands": ["npm test -- src/ui/StartScreen.test.tsx src/ui/MatchScreen.test.tsx", "npm run typecheck"],
  "contract": {
    "version": 2,
    "kind": "implementation",
    "requirements": [],
    "requirementRefs": ["docs/features/gameplay-core.md#GAME-FR-06", "docs/features/gameplay-core.md#GAME-FR-08", "docs/PRD.md#PRD-ACC-01", "docs/PRD.md#PRD-ACC-02", "docs/PRD.md#PRD-ACC-04"],
    "acceptanceCriteria": [
      "Component tests reject empty, 17-character, apostrophe-containing and duplicate-by-case aliases while accepting a valid pair",
      "Start match is disabled until both aliases are valid and passes both names into the match screen",
      "Arrow keys move focus across the board without wrapping past an edge, Enter and Space place on the focused empty square, and occupied squares ignore both keys",
      "The active alias and mark appear in a polite live region and change after each placement",
      "While a bomb is pending the board ignores pointer and keyboard placement",
      "Quit shows the discard confirmation; Keep playing returns to the board and Quit returns to the start screen with prefilled names",
      "The end screen names the winner or declares a draw, offers rematch with the same aliases and X starting, and offers change players"
    ],
    "constraints": ["Screens receive remembered aliases and completion callbacks as props; no direct local storage access in src/ui"],
    "constraintRefs": ["docs/PRD.md#PRD-CON-02"],
    "references": ["docs/features/gameplay-core.md#GAME-FR-06"]
  }
}
```

```forge-task
{
  "id": "GAME-5",
  "title": "Persist completed matches and alias slots",
  "description": "Implement the ledger store over local storage: read and write tictacboom.ledger.v1 with schemaVersion 1, aliases aggregated per LedgerEntry and slots for each mark; recordMatch applies plays, wins, draws, losses, blownUp and bombsSurvived exactly per LB-FR-07 and preserves the first display spelling of a case-insensitive alias. Reset corrupt or unsupported stored data to an empty ledger with a notice. Wire the store into App so a finished match is recorded once, the start screen prefills from slots, and a storage exception shows a dismissible notice without interrupting play. Do not build the leaderboard screen, export or import.",
  "ownerAgent": "data-engineer",
  "dependencies": ["GAME-4"],
  "expectedOutputs": ["src/leaderboard/store.ts", "src/leaderboard/store.test.ts", "src/ui/Notice.tsx", "src/ui/Notice.test.tsx", "src/App.tsx"],
  "validationCommands": ["npm test -- src/leaderboard/store.test.ts src/ui/Notice.test.tsx", "npm run typecheck"],
  "contract": {
    "version": 2,
    "kind": "implementation",
    "requirements": [],
    "requirementRefs": ["docs/features/gameplay-core.md#GAME-FR-07", "docs/features/gameplay-core.md#GAME-FR-06", "docs/features/leaderboard.md#LB-FR-07", "docs/features/leaderboard.md#LB-FR-09", "docs/PRD.md#PRD-SEC-01"],
    "acceptanceCriteria": [
      "A win increments winner plays/wins, loser plays/losses, and a draw increments plays and draws for both",
      "Each detonation increments blownUp for the player whose mark was removed and bombsSurvived for the other; a fizzle increments bombsSurvived for both",
      "Recording the same finished match through the App completion path stores exactly one update",
      "Alias identity is case-insensitive and keeps the spelling first stored",
      "A throwing or full local storage leaves the match playable and shows the dismissible not-saved notice",
      "Corrupt JSON, a wrong schemaVersion and a non-array aliases field each reset to an empty ledger with a notice instead of an exception"
    ],
    "constraints": ["Store keys are exactly tictacboom.ledger.v1 and tictacboom.settings.v1", "No network access from the store"],
    "constraintRefs": [],
    "references": ["docs/PRD.md#6.3 Key Interfaces"]
  }
}
```

### Phase 3: End-to-end Verification

```forge-task
{
  "id": "GAME-6",
  "title": "Verify a full match in a browser",
  "description": "Add a Playwright journey that starts from the start screen, enters two aliases, plays a complete match to a win or draw using only the keyboard, and asserts the board locks while a bomb is pending and unlocks after resolution. Choose an integer seed via the URL that produces at least one detonation and at least one removal; assert the end screen, the recorded ledger aggregates, and a second match from Rematch. Add a second case that quits mid-match and asserts no new record. Do not test leaderboard export or visual effects here.",
  "ownerAgent": "qa-engineer",
  "dependencies": ["GAME-5"],
  "expectedOutputs": ["tests/game.spec.ts"],
  "validationCommands": ["npx playwright install chromium", "npm run test:e2e -- tests/game.spec.ts"],
  "contract": {
    "version": 2,
    "kind": "implementation",
    "requirements": [],
    "requirementRefs": ["docs/features/gameplay-core.md#GAME-FR-05", "docs/features/gameplay-core.md#GAME-FR-07", "docs/PRD.md#PRD-ACC-01"],
    "acceptanceCriteria": [
      "The seeded journey observes at least one detonation and the corresponding mark removal before the match ends",
      "Placement attempts during the pending bomb change nothing, and placement succeeds after resolution",
      "The journey reaches a win or draw through keyboard input only",
      "The ledger shows the expected plays, wins or draws for both aliases after one completed match and again after Rematch",
      "The quit case leaves the ledger unchanged"
    ],
    "constraints": ["Use the seed query parameter rather than stubbing randomness in the browser", "Do not assert animation durations here; Presentation owns them"],
    "constraintRefs": [],
    "references": ["docs/PRD.md#6.5 Randomness"]
  }
}
```

---

## 6. Testing Strategy

| Level | Scope | Approach |
|-------|-------|----------|
| Unit | board, bomb selection, RNG, match sequencing | Vitest with injected RNG and fixed board fixtures |
| Component | start, match, quit dialog, notices | Testing Library with user-event for keyboard and pointer input |
| End-to-end | full match, bomb lock, recording, rematch, quit discard | Playwright with a seeded URL and two browser journeys |

Key test scenarios:

1. First turn is bomb-free even when the RNG always detonates.
2. A winning placement ends the game and refuses a pending bomb.
3. A bomb on an empty square fizzles and increments both players' survived counts.
4. Alias validation rejects trims, illegal characters, over-length names and case-insensitive duplicates.
5. Keyboard-only play, including arrow movement and Space placement.
6. Quit confirmation discards and leaves the ledger unchanged.

---

## 7. Acceptance Criteria

1. Two aliases start a fresh match in one click from valid input.
2. Every turn after the first begins with a 25% bomb roll, and the bomb cannot cancel a win.
3. A finished match records exactly once; an abandoned one records nothing.
4. A complete match is playable with the keyboard alone.
5. The board and controls remain usable at 390x844 without horizontal scrolling.

---

## 8. Open Questions

| # | Question | Default Assumption |
|---|----------|--------------------|
| 1 | Does the starting mark alternate between matches? | No; X starts every match and players may swap aliases on the start screen |
| 2 | Can players change an alias mid-match? | No; change players returns to the start screen and abandons the match |
| 3 | Is there a turn timer? | No timer in v1 |
| 4 | Can a bomb detonate on the final empty square? | Yes, it fizzles there; the draw is only decided by a placement |
