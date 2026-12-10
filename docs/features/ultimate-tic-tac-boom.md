# Feature: Ultimate Tic Tac Boom

## 1. Feature Overview

**Feature Name:** Ultimate Tic Tac Boom
**Parent Document:** [PRD](../PRD.md)
**Status:** Approved
**Summary:** Add an Ultimate Tic-Tac-Toe-inspired pass-and-play mode to Tic Tac Boom, keeping the existing Classic mode, bomb theatre, aliases, and combined leaderboard.
**Scope:** A second mode with nine nested 3×3 boards, move routing, mini-board and macro-board outcomes, existing bomb rules scoped to the playable mini-board, and integration with the existing match lifecycle.
**Dependencies:** Gameplay Core, Presentation

## 2. Context: Existing System State

**Completed Feature Tasks:** Gameplay Core (`GAME-1`–`GAME-6`), Leaderboard (`LB-1`–`LB-5`), and Presentation (`FX-1`–`FX-5`) are complete.

**Relevant Existing Components:**

- `src/game/board.ts`, `bomb.ts`, `rng.ts`, and `match.ts` provide immutable board rules, bomb rolls, seeded randomness, and the Classic match state machine.
- `src/App.tsx` owns in-memory navigation and submits each completed result to the ledger.
- `src/ui/StartScreen.tsx`, `MatchScreen.tsx`, and `Board.tsx` provide alias entry, Classic play, and keyboard-accessible 3×3 placement.
- `src/ui/BombSequence.tsx`, `MuteToggle.tsx`, and `src/audio/audio.ts` provide the existing bomb timing, mute, and synthesized cues.
- `src/leaderboard/store.ts` aggregates completed matches by alias without keeping match history.

**Existing Agents Involved:**

- `game-engineer`: new pure Ultimate board and match rules.
- `ui-engineer`: mode selection and Ultimate match presentation.
- `qa-engineer`: deterministic browser journey and Classic regression coverage.
- `presentation-engineer`: existing bomb effects are reused without changing their rules or timing.
- `data-engineer`: no change; the existing `MatchResult` and aggregation contract remains in use.

**Established Conventions:** Keep gameplay rules pure and immutable, inject the RNG, test bomb ordering with an explicit sequence, keep navigation in `App.tsx`, use the existing store for completed results, and preserve keyboard, touch-target, reduced-motion, mute, and zero-network behavior.

## 3. Feature Goals and Non-Goals

### 3.1 Goals

- Let players choose Classic or Ultimate before a match while reusing the existing aliases.
- Implement standard Ultimate Tic-Tac-Toe routing across nine mini-boards.
- Preserve the Tic Tac Boom twist: the opening placement is bomb-free; later turns retain the existing 25% chance and bomb sequence.
- Record Ultimate results in the existing combined per-alias leaderboard.
- Keep both modes playable by keyboard and on a phone, with the current bomb theatre and reduced-motion behavior.

### 3.2 Non-Goals

- Changing Classic board rules, bomb behavior, appearance, or match flow.
- New bomb types, a different probability, or bombs that affect a board other than the selected playable mini-board.
- Separate leaderboards, match history, online play, AI, undo, or new runtime dependencies.
- Reopening or unclaiming a closed mini-board.

## 4. User Stories

```forge-requirement
{"id":"FT-ULT-US-01","kind":"story","text":"As a pair sharing one device, I want to choose Classic or Ultimate before starting so that we can play either Tic Tac Boom format with the same aliases."}
```

```forge-requirement
{"id":"FT-ULT-US-02","kind":"story","text":"As a player, I want my local move to route my opponent to another mini-board so that the match has the strategic constraints of Ultimate Tic-Tac-Toe."}
```

| ID | Canonical Source | Ownership | Priority |
|----|------------------|-----------|----------|
| FT-ULT-US-01 | This feature, Section 4 | Owns | Must |
| FT-ULT-US-02 | This feature, Section 4 | Owns | Must |
| US-02 | [Vision](../PRD.md#US-02) | Participates | Must |
| US-03 | [Vision](../PRD.md#US-03) | Participates | Must |
| US-05 | [Vision](../PRD.md#US-05) | Participates | Must |

## 5. Technical Approach

### 5.1 Impact on Existing Architecture

- Add mode selection to `StartScreen.tsx` and retain the selected mode in `App.tsx`'s in-memory match view.
- Keep `MatchScreen.tsx` and the Classic engine path unchanged; route Ultimate matches to a dedicated screen and pure rules modules.
- Pass completed Ultimate outcomes through the existing `MatchResult` path so the ledger records each result exactly once and combines it with Classic totals.
- Reuse `Board.tsx` for the focused playable mini-board and `BombSequence.tsx` for its local 0–8 bomb target. No presentation timing or sound changes are required.

### 5.2 New Components

- `src/game/ultimate-board.ts` and `ultimate-board.test.ts`: nested-board state, legal target calculation, mini-board closure, and macro-board outcomes.
- `src/game/ultimate-match.ts` and `ultimate-match.test.ts`: Ultimate turn state, board selection, bomb lifecycle, placement, and results.
- `src/ui/UltimateBoard.tsx` and its component test: mini-board overview, target selection when needed, and the focused 3×3 placement surface.
- `src/ui/UltimateMatchScreen.tsx` and its component test: match orchestration, status announcements, bomb sequence, quit, finish, and rematch behavior.
- `tests/ultimate.spec.ts`: browser journey for mode selection and routed play.

### 5.3 Technology Additions

None. Use the existing React, TypeScript, Vitest, and Playwright stack and no new runtime package.

## 6. Functional Requirements

```forge-requirement
{"id":"FT-ULT-FR-01","kind":"requirement","text":"Offer Classic and Ultimate on the start screen, default to Classic, and pass the selected mode with the existing validated aliases into a match. Rematches stay in the same mode; changing players returns to the mode selector with aliases prefilled."}
```

```forge-requirement
{"id":"FT-ULT-FR-02","kind":"requirement","text":"Represent Ultimate play as nine mini-boards, each using the existing 3×3 mark rules. X starts and may choose any open mini-board and empty cell. After a placement in local cell 0–8, the next player is routed to mini-board 0–8 at that same index if it is open; otherwise the next player may choose any open mini-board."}
```

```forge-requirement
{"id":"FT-ULT-FR-03","kind":"requirement","text":"Claim a mini-board as soon as one mark completes a row, column, or diagonal in it; close a full mini-board with no winner as neutral. End the match immediately when a mark claims three mini-boards in a row, column, or diagonal. If every mini-board is closed without a macro-board winner, end in a draw."}
```

```forge-requirement
{"id":"FT-ULT-FR-04","kind":"requirement","text":"Keep a claimed or neutral mini-board closed and immune to bombs. A turn with a forced open mini-board starts there; when the route points to a closed mini-board, require the player to choose an open mini-board before that turn's bomb roll."}
```

```forge-requirement
{"id":"FT-ULT-FR-05","kind":"requirement","text":"Keep the first placement bomb-free. At the start of every later turn, roll once with the existing 0.25 constant. The bomb targets one of the nine local cells in the turn's selected open mini-board, including empty cells; resolve a hit or fizzle before that player places. Use the existing injected RNG and reject further actions after the match ends."}
```

```forge-requirement
{"id":"FT-ULT-FR-06","kind":"requirement","text":"Record each Ultimate win or draw exactly once through the existing match-result and ledger path; combine plays, wins, draws, losses, blown-up, and survived totals with Classic results for the same aliases. Abandoned matches are not recorded."}
```

```forge-requirement
{"id":"FT-ULT-FR-07","kind":"requirement","text":"Keep the Ultimate match keyboard-completable with visible focus and polite status announcements for the active player, required or selectable mini-board, bomb, and result. Keep interactive targets at least 44 by 44 CSS pixels where the phone layout permits, and retain visible bomb/fizzle labels with reduced motion and sound off."}
```

```forge-requirement
{"id":"FT-ULT-FR-08","kind":"requirement","text":"Use the existing bomb sequence and synthesized cues without adding external assets, network requests, or runtime dependencies; presentation must not change engine outcomes or bomb timing."}
```

| ID | Canonical Source | Affects Existing | Priority |
|----|------------------|-----------------|----------|
| FT-ULT-FR-01 | This feature, Section 6 | Yes: `StartScreen.tsx`, `App.tsx` | Must |
| FT-ULT-FR-02 | This feature, Section 6 | No: new Ultimate rules | Must |
| FT-ULT-FR-03 | This feature, Section 6 | No: new Ultimate rules | Must |
| FT-ULT-FR-04 | This feature, Section 6 | No: new Ultimate rules | Must |
| FT-ULT-FR-05 | This feature, Section 6 | No: new Ultimate rules | Must |
| FT-ULT-FR-06 | This feature, Section 6 | Yes: `App.tsx` result integration | Must |
| FT-ULT-FR-07 | This feature, Section 6 | Yes: new Ultimate UI | Must |
| FT-ULT-FR-08 | This feature, Section 6 | Yes: reuses Presentation components | Must |

## 7. Non-Functional Requirements

| ID | Canonical Source | Priority |
|----|------------------|----------|
| PRD-CON-01 | [Vision](../PRD.md#PRD-CON-01) | Must |
| PRD-CON-02 | [Vision](../PRD.md#PRD-CON-02) | Must |
| PRD-NFR-02 | [Vision](../PRD.md#PRD-NFR-02) | Must |
| PRD-ACC-01 | [Vision](../PRD.md#PRD-ACC-01) | Must |
| PRD-ACC-02 | [Vision](../PRD.md#PRD-ACC-02) | Must |
| PRD-ACC-04 | [Vision](../PRD.md#PRD-ACC-04) | Must |
| PRD-ACC-05 | [Vision](../PRD.md#PRD-ACC-05) | Must |
| PRD-ACC-06 | [Vision](../PRD.md#PRD-ACC-06) | Must |

## 8. Agent Impact Assessment

### 8.1 Existing Agents - Extended Responsibilities

| Agent | New Responsibilities | Modified Boundaries |
|-------|---------------------|-------------------|
| `game-engineer` | Own the nested board model, Ultimate routing, mini-board closure, macro outcomes, and Ultimate turn/bomb state machine. | Adds new modules; existing Classic modules and contracts remain unchanged. |
| `ui-engineer` | Add the mode selector, Ultimate board overview, focused playable board, and match screen. | Extends `App.tsx` composition; leaves the Classic match screen and its board interaction intact. |
| `qa-engineer` | Add deterministic Ultimate browser coverage and verify Classic remains the default. | Adds one new spec; existing journeys remain unchanged. |

### 8.2 New Agents Required

None. Existing specialists cover the rules, UI, and verification.

### 8.3 Existing Agents - No Changes

| Agent | Reason |
|-------|--------|
| `presentation-engineer` | The existing `BombSequence`, audio cues, mute gate, and reduced-motion behavior are reused around the focused mini-board. |
| `data-engineer` | The existing result shape and combined ledger aggregation already support the mode; no schema or codec change is needed. |
| `project-orchestrator`, `workflow-orchestrator`, `forge-team-builder` | Orchestration responsibilities do not change. |

## 9. Implementation Phases

### Task and Check Review

| ID | Observable outcome | Owner | Prerequisite interface | Outputs and checks | Exclusions |
|----|--------------------|-------|------------------------|--------------------|------------|
| ULT-1 | Pure nested board rules determine legal routing and macro outcomes. | `game-engineer` | Existing `Mark`, `Board`, and 3×3 win rules (`GAME-2`) | `ultimate-board.ts`, `ultimate-board.test.ts`; focused unit test and typecheck | Match timing, bombs, UI |
| ULT-2 | A deterministic Ultimate match state machine enforces turn order and scoped bombs. | `game-engineer` | ULT-1 board API; existing match result and RNG conventions (`GAME-3`) | `ultimate-match.ts`, `ultimate-match.test.ts`; focused unit test and typecheck | React and storage |
| ULT-3 | Players can select and finish Ultimate matches through the app UI and existing ledger. | `ui-engineer` | ULT-2; existing composition, alias, store, and bomb-sequence APIs (`GAME-4`, `GAME-5`, `FX-3`, `FX-4`) | Start/App and Ultimate UI tests; focused component tests and typecheck | Classic UI redesign, new effects, ledger schema |
| ULT-4 | A browser journey proves mode selection and routed Ultimate play without regressing Classic entry. | `qa-engineer` | ULT-3 and seeded browser conventions (`GAME-6`) | `tests/ultimate.spec.ts`; focused Playwright run | Leaderboard file journey |

### Phase 1: Ultimate Board Rules

```forge-task
{
  "id": "ULT-1",
  "title": "Implement Ultimate nested-board rules",
  "description": "Implement an immutable model for nine 3x3 mini-boards. Calculate the forced next mini-board from the prior local cell, permit free choice when that destination is closed, close a mini-board on a local win or full-board neutral draw, and detect macro-board wins and the all-boards-closed draw. Keep the module pure and separate from turn timing, bombs, React, and storage.",
  "ownerAgent": "game-engineer",
  "dependencies": ["GAME-2"],
  "expectedOutputs": ["src/game/ultimate-board.ts", "src/game/ultimate-board.test.ts"],
  "validationCommands": ["npm test -- src/game/ultimate-board.test.ts", "npm run typecheck"],
  "contract": {
    "version": 2,
    "kind": "implementation",
    "requirements": [],
    "requirementRefs": ["docs/features/ultimate-tic-tac-boom.md#FT-ULT-FR-02", "docs/features/ultimate-tic-tac-boom.md#FT-ULT-FR-03"],
    "acceptanceCriteria": [
      "Tests prove moves are routed by local cell index and any open board is legal when the routed board is closed",
      "A local line claims its mini-board and a full local board without a line closes as neutral",
      "A line of three claimed mini-boards wins for that mark",
      "A draw is reported only when all mini-boards are closed and there is no macro-board winner",
      "Every operation leaves the input board unchanged"
    ],
    "constraints": ["Use the existing `Mark` and 3x3 board conventions", "Do not change Classic rules or files"],
    "constraintRefs": ["docs/PRD.md#PRD-CON-01"],
    "references": ["docs/features/gameplay-core.md#GAME-FR-01", "docs/features/gameplay-core.md#GAME-FR-02"]
  }
}
```

### Phase 2: Ultimate Match and Application Flow

```forge-task
{
  "id": "ULT-2",
  "title": "Implement Ultimate match sequencing and bombs",
  "description": "Implement the pure Ultimate match state machine over ULT-1. X chooses any open mini-board for the opening move; later turns begin with the forced open board or require a board choice when the route is closed. After a free-choice board is selected, roll exactly once with the existing 0.25 chance, target a local cell only in that open board, commit hit or fizzle before placement, and check local and macro outcomes immediately after placement. Return the existing match-result shape and counters. Keep RNG injected and keep React, timers, promises, and storage out of the rules layer.",
  "ownerAgent": "game-engineer",
  "dependencies": ["ULT-1", "GAME-3"],
  "expectedOutputs": ["src/game/ultimate-match.ts", "src/game/ultimate-match.test.ts"],
  "validationCommands": ["npm test -- src/game/ultimate-match.test.ts", "npm run typecheck"],
  "contract": {
    "version": 2,
    "kind": "implementation",
    "requirements": [],
    "requirementRefs": ["docs/features/ultimate-tic-tac-boom.md#FT-ULT-FR-04", "docs/features/ultimate-tic-tac-boom.md#FT-ULT-FR-05", "docs/features/ultimate-tic-tac-boom.md#FT-ULT-FR-06"],
    "acceptanceCriteria": [
      "The opening placement never rolls; each later turn rolls exactly once after any required free-choice board selection",
      "Bomb targets and commits are confined to the selected open mini-board, and placement is refused while a bomb is pending",
      "A fizzle and a hit update blownUp and survived counters according to the existing glossary",
      "A macro-board win ends the match before any later bomb roll; finished or abandoned matches reject further actions",
      "A completed result has the shape accepted by the existing ledger and is unavailable for an abandoned match"
    ],
    "constraints": ["Use an explicit sequence RNG in bomb tests; the strict detonation boundary remains 0.25", "Do not modify `src/game/match.ts` or the Classic match contract"],
    "constraintRefs": [],
    "references": ["docs/features/gameplay-core.md#GAME-FR-03", "docs/features/gameplay-core.md#GAME-FR-05", "docs/features/gameplay-core.md#GAME-FR-07", "docs/features/gameplay-core.md#6. Testing Strategy", "docs/PRD.md#6.5 Randomness"]
  }
}
```

```forge-task
{
  "id": "ULT-3",
  "title": "Integrate Ultimate mode into the app",
  "description": "Add a Classic-default mode selector to StartScreen and route the selected mode through App.tsx to the existing Classic MatchScreen or a new UltimateMatchScreen. Build a macro-board overview and a focused 3x3 playable mini-board so phone targets remain usable; when a player has a free board choice, let them choose an open mini-board before its bomb roll. Reuse existing alias validation, Board keyboard interaction, BombSequence, audio/mute controls, quit flow, and ledger callback. Rematches retain the selected mode, results are recorded once, and no new ledger fields are introduced.",
  "ownerAgent": "ui-engineer",
  "dependencies": ["ULT-2", "GAME-4", "GAME-5", "FX-3", "FX-4"],
  "expectedOutputs": ["src/App.tsx", "src/App.test.tsx", "src/ui/StartScreen.tsx", "src/ui/StartScreen.test.tsx", "src/ui/UltimateBoard.tsx", "src/ui/UltimateBoard.test.tsx", "src/ui/UltimateMatchScreen.tsx", "src/ui/UltimateMatchScreen.test.tsx"],
  "validationCommands": ["npm test -- src/App.test.tsx src/ui/StartScreen.test.tsx src/ui/UltimateBoard.test.tsx src/ui/UltimateMatchScreen.test.tsx", "npm run typecheck"],
  "contract": {
    "version": 2,
    "kind": "implementation",
    "requirements": [],
    "requirementRefs": ["docs/features/ultimate-tic-tac-boom.md#FT-ULT-FR-01", "docs/features/ultimate-tic-tac-boom.md#FT-ULT-FR-06", "docs/features/ultimate-tic-tac-boom.md#FT-ULT-FR-07", "docs/features/ultimate-tic-tac-boom.md#FT-ULT-FR-08", "docs/PRD.md#PRD-ACC-01", "docs/PRD.md#PRD-ACC-02", "docs/PRD.md#PRD-ACC-04", "docs/PRD.md#PRD-NFR-02"],
    "acceptanceCriteria": [
      "The start screen defaults to Classic, passes the selected mode with validated aliases, and exposes Ultimate",
      "Ultimate shows routed or selectable open boards with accessible status; the focused placement surface supports pointer and roving-keyboard input",
      "The active mini-board's bomb target, fizzle, hit, and input lock are visible and use the existing timing/mute/reduced-motion behavior",
      "Ultimate win, draw, quit, change-player, rematch, and leaderboard actions follow the existing lifecycle",
      "The existing Classic screen and Classic match recording continue to work through App.tsx tests",
      "Each finished Ultimate result reaches the existing ledger exactly once with combined per-alias totals"
    ],
    "constraints": ["All interactive controls meet the existing 44px target and focus requirements", "No runtime dependency, network asset, or storage schema change"],
    "constraintRefs": [],
    "references": ["docs/features/gameplay-core.md#4. UI / Interaction Design", "docs/features/presentation.md#4. UI / Interaction Design", "docs/features/leaderboard.md#LB-FR-07"]
  }
}
```

### Phase 3: Browser Verification

```forge-task
{
  "id": "ULT-4",
  "title": "Verify Ultimate mode in a browser journey",
  "description": "Add a Playwright journey that starts with the existing aliases, confirms Classic remains the default, selects Ultimate, plays the opening move, and verifies the opponent is routed to the matching open mini-board. Exercise the free-choice path after routing to a closed board and verify the bomb sequence visibly stays on the selected open board. Use a committed URL seed and fake clock for reproducibility; drive the UI only and do not write local storage directly.",
  "ownerAgent": "qa-engineer",
  "dependencies": ["ULT-3", "GAME-6"],
  "expectedOutputs": ["tests/ultimate.spec.ts"],
  "validationCommands": ["npm run test:e2e -- tests/ultimate.spec.ts"],
  "contract": {
    "version": 2,
    "kind": "implementation",
    "requirements": [],
    "requirementRefs": ["docs/features/ultimate-tic-tac-boom.md#FT-ULT-FR-01", "docs/features/ultimate-tic-tac-boom.md#FT-ULT-FR-02", "docs/features/ultimate-tic-tac-boom.md#FT-ULT-FR-04", "docs/features/ultimate-tic-tac-boom.md#FT-ULT-FR-05", "docs/features/ultimate-tic-tac-boom.md#FT-ULT-FR-07"],
    "acceptanceCriteria": [
      "The browser journey executes at least one test and proves Classic remains the default start mode",
      "After a move, the next player can place only in the routed open mini-board",
      "When the routed board is closed, the journey can select another open board and the turn's bomb does not target a different board",
      "The journey uses a committed seed and controlled clock rather than wall-clock sleeps"
    ],
    "constraints": ["Use accessible roles and labels rather than CSS selectors", "Do not change existing Playwright journeys"],
    "constraintRefs": [],
    "references": ["docs/features/gameplay-core.md#6. Testing Strategy", "docs/features/presentation.md#6. Testing Strategy"]
  }
}
```

## 10. Testing Strategy

| Level | Scope | Approach |
|-------|-------|----------|
| Unit | Nested board routing, closure, macro outcomes, turn and bomb sequencing | Pure Vitest tests with immutable board assertions and explicit RNG sequences |
| Component | Mode selection, focused-board interaction, status, result lifecycle | Testing Library user events through `App` and the Ultimate screens |
| End-to-end | Select Ultimate, route a move, choose a board when free, resolve a scoped bomb | Playwright with `?seed=<integer>` and fake-clock control |
| Regression | Existing Classic start, gameplay, bomb order, and ledger write path | Run focused current Classic tests alongside affected integration tests |

Key scenarios:

1. A local move routes to the corresponding open mini-board; a closed destination permits any open board.
2. Local wins and neutral full boards close permanently; macro wins take precedence over a final-board draw.
3. Bomb boundary and pending-event ordering match the existing 0.25 convention, including a bomb confined to the selected board.
4. Mode selection defaults to Classic; Ultimate rematches retain mode and completed results update combined alias totals once.
5. Keyboard placement and free-board choice work with reduced motion and sound muted.

## 11. Rollback Considerations

- Remove the new Ultimate rules, screens, tests, and mode-selection wiring to restore the previous app composition.
- Revert the feature row in `docs/PRD.md` and this feature document.
- No migration or ledger rollback is needed because mode results use the existing aggregate schema.
- Existing Classic engine modules and Classic match UI are not replaced; their focused tests verify the rollback boundary.

## 12. Acceptance Criteria

1. Players can start either Classic or Ultimate with the existing aliases; Classic remains the default and unchanged.
2. Ultimate enforces local-cell routing, neutral closure, macro-board wins, and match draws exactly as specified.
3. Existing bomb probability, first-move exception, animation, mute, and reduced-motion behavior apply in Ultimate; bombs affect only the selected open mini-board.
4. Ultimate records finished matches once in the existing combined leaderboard and never records an abandoned match.
5. Unit, component, and browser checks cover the new rules and integration, while affected Classic tests remain passing.

## 13. Open Questions

| # | Question | Default Assumption |
|---|----------|--------------------|
| 1 | Is a macro-board overview plus one enlarged playable mini-board an acceptable phone layout instead of 81 simultaneously interactive cells? | Yes; it preserves visible match context and the existing 44px target requirement. |
| 2 | When the last move routes to a closed mini-board, should the player choose an open mini-board before the bomb roll? | Yes; it makes the bomb's selected-board scope explicit while keeping the bomb before placement. |
| 3 | Should the mode label be “Ultimate” or “Ultimate Tic Tac Boom”? | Use “Ultimate” in the selector and “Ultimate Tic Tac Boom” as the match subtitle. |
