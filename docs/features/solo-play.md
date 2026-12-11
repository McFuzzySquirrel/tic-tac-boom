# Feature: Solo Play

## 1. Feature Overview

- **Feature Name:** Solo Play
- **Parent Document:** [PRD](../PRD.md)
- **Status:** Approved
- **Summary:** Let one person play an offline computer opponent in Classic or Ultimate.
- **Scope:** One challenging computer level, selectable starting player, existing match and bomb rules, and no solo leaderboard records.
- **Dependencies:** Gameplay Core, Presentation, Ultimate Tic Tac Boom

## 2. Context: Existing System State

Gameplay Core (`GAME-1`–`GAME-6`), Leaderboard (`LB-1`–`LB-5`), Presentation (`FX-1`–`FX-5`) and Ultimate (`ULT-1`–`ULT-4`) are complete. Pure rules in `src/game/` supply legal moves and bomb state; `App.tsx` controls navigation and ledger writes; match screens own bomb presentation and turn interaction. The game, UI and QA engineers cover this increment. Preserve immutable rules, injected bomb randomness, accessible controls and existing two-player behavior.

## 3. Feature Goals and Non-Goals

### 3.1 Goals

- Play either mode against a reasonably challenging built-in opponent.
- Choose whether the human or computer starts, without changing two-player records or remembered aliases.

### 3.2 Non-Goals

- External AI, online play, selectable difficulties, new bomb rules, storage schema changes, or recording solo results.

## 4. User Stories

```forge-requirement
{"id":"SOLO-US-01","kind":"story","text":"As a person playing alone, I want a local computer opponent in either game mode so I can enjoy a match without another player."}
```

| ID | Canonical Source | Ownership | Priority |
|----|------------------|-----------|----------|
| SOLO-US-01 | This feature | Owns | Must |

## 5. Technical Approach

### 5.1 Impact on Existing Architecture

`StartScreen.tsx` and `App.tsx` provide solo setup and distinguish solo matches from recorded two-player matches. Both match screens schedule computer actions using the existing engines and presentation lifecycle. Solo play never writes remembered two-player slots or leaderboard results.

### 5.2 New Components

Pure computer strategy under `src/game/`, focused tests, and a seeded Playwright solo journey. Computer move selection does not consume the bomb RNG.

### 5.3 Technology Additions

None; reuse the existing stack without network calls or new runtime packages.

## 6. Functional Requirements

```forge-requirement
{"id":"SOLO-FR-01","kind":"requirement","text":"Offer solo and two-player setup in Classic and Ultimate, preserving two-player as the default. Solo accepts one valid human alias and lets the player choose whether the human or computer is X and starts; identify the computer distinctly."}
```

```forge-requirement
{"id":"SOLO-FR-02","kind":"requirement","text":"Use one reasonably challenging local computer level that chooses only legal moves, prioritizes immediate wins and blocks, and respects Ultimate's selected mini-board and macro-board rules. Do not consume the match bomb RNG to choose moves."}
```

```forge-requirement
{"id":"SOLO-FR-03","kind":"requirement","text":"Run computer turns through existing match rules: choose an open Ultimate mini-board before its bomb roll when required, then choose a placement after the bomb resolves and its presentation finishes. Prevent human board actions during computer turns."}
```

```forge-requirement
{"id":"SOLO-FR-04","kind":"requirement","text":"Do not record solo matches or modify remembered two-player alias slots. Rematches retain the mode, opponent and starting player; quitting or changing players cancels pending computer actions."}
```

```forge-requirement
{"id":"SOLO-FR-05","kind":"requirement","text":"Keep computer turns and results visible and politely announced, with keyboard access, mute and reduced-motion behavior preserved. Existing two-player journeys remain unchanged."}
```

| ID | Canonical Source | Affects Existing | Priority |
|----|------------------|------------------|----------|
| SOLO-FR-01–05 | This feature | Yes: setup, match screens and composition | Must |

## 7. Non-Functional Requirements

| ID | Canonical Source | Priority |
|----|------------------|----------|
| PRD-CON-01, PRD-CON-02 | [Vision](../PRD.md) | Must |
| PRD-NFR-02, PRD-ACC-01, PRD-ACC-02, PRD-ACC-04, PRD-ACC-05, PRD-ACC-06 | [Vision](../PRD.md) | Must |

## 8. Agent Impact Assessment

### 8.1 Existing Agents - Extended Responsibilities

| Agent | New Responsibilities | Modified Boundaries |
|-------|----------------------|---------------------|
| `game-engineer` | Pure computer move selection and tests | Adds strategy without changing match rules or bomb randomness. |
| `ui-engineer` | Solo setup, turn orchestration, isolation and component tests | Extends both match screens and App without changing the ledger schema. |
| `qa-engineer` | Deterministic solo browser journeys | Exercises both game modes and two-player regression. |

### 8.2 New Agents Required

None.

### 8.3 Existing Agents - No Changes

The `data-engineer` and `presentation-engineer` retain their existing storage and effects contracts. Orchestrator responsibilities do not change.

## 9. Implementation Phases

### Task and Check Review

| ID | Observable outcome | Owner | Prerequisite interface | Outputs and checks | Exclusions |
|----|--------------------|-------|------------------------|--------------------|------------|
| SOLO-1 | Legal, tactical decisions in both modes | `game-engineer` | Existing board APIs | Strategy and unit tests | UI, bombs, storage |
| SOLO-2 | Solo setup and safe turn orchestration in both modes | `ui-engineer` | SOLO-1 strategy API | App, screens and component tests | Ledger schema, new effects |
| SOLO-3 | Browser journeys and player documentation | `qa-engineer` | SOLO-2 UI | Playwright spec and README | Product changes |

### Phase 1: Computer Strategy

```forge-task
{
  "id": "SOLO-1",
  "title": "Implement computer move decisions",
  "description": "Implement pure bounded computer move selection for Classic and Ultimate. Choose legal moves, prioritize immediate wins and blocks, respect selected or freely chosen Ultimate mini-boards, and do not consume the match bomb RNG. Do not change match rules, UI, or storage.",
  "ownerAgent": "game-engineer",
  "dependencies": ["ULT-2"],
  "expectedOutputs": ["src/game/computer.ts", "src/game/computer.test.ts"],
  "validationCommands": ["npm test -- src/game/computer.test.ts", "npm run typecheck"],
  "contract": {
    "version": 2,
    "kind": "implementation",
    "requirements": [],
    "requirementRefs": ["docs/features/solo-play.md#SOLO-FR-02"],
    "acceptanceCriteria": ["Unit tests cover legal moves, immediate wins and blocks for both marks and Ultimate legal board choice", "Selection does not mutate input or consume the match bomb RNG"],
    "constraints": ["Keep decision work bounded and independent of React, timers and storage"],
    "constraintRefs": [],
    "references": ["docs/features/ultimate-tic-tac-boom.md#FT-ULT-FR-02", "docs/features/gameplay-core.md#GAME-FR-05"]
  }
}
```

### Phase 2: Solo Integration

```forge-task
{
  "id": "SOLO-2",
  "title": "Integrate solo setup and turns",
  "description": "Add accessible solo setup and computer turn orchestration to Classic and Ultimate via App and the existing state machines. Preserve two-player defaults, bomb sequencing, quit, rematch, audio and reduced motion. Do not record solo results or modify remembered two-player slots.",
  "ownerAgent": "ui-engineer",
  "dependencies": ["SOLO-1", "ULT-3"],
  "expectedOutputs": ["src/App.tsx", "src/App.test.tsx", "src/ui/StartScreen.tsx", "src/ui/StartScreen.test.tsx", "src/ui/MatchScreen.tsx", "src/ui/MatchScreen.test.tsx", "src/ui/UltimateMatchScreen.tsx", "src/ui/UltimateMatchScreen.test.tsx", "src/ui/ui.css"],
  "validationCommands": ["npm test -- src/App.test.tsx src/ui/StartScreen.test.tsx src/ui/MatchScreen.test.tsx src/ui/UltimateMatchScreen.test.tsx", "npm run typecheck"],
  "contract": {
    "version": 2,
    "kind": "implementation",
    "requirements": [],
    "requirementRefs": ["docs/features/solo-play.md#SOLO-FR-01", "docs/features/solo-play.md#SOLO-FR-03", "docs/features/solo-play.md#SOLO-FR-04", "docs/features/solo-play.md#SOLO-FR-05", "docs/PRD.md#PRD-ACC-01", "docs/PRD.md#PRD-ACC-02", "docs/PRD.md#PRD-ACC-06"],
    "acceptanceCriteria": ["App tests exercise both starting choices and prove solo results and aliases do not change stored two-player records", "Both match screen tests cover computer moves after bomb sequence completion, input locking, cancellation and rematch", "Existing two-player setup and match tests remain passing"],
    "constraints": ["Keep X as the first mark and retain the existing bomb timing and result contract", "Add no storage schema or runtime dependency"],
    "constraintRefs": [],
    "references": ["docs/features/gameplay-core.md#GAME-FR-06", "docs/features/gameplay-core.md#GAME-FR-07"]
  }
}
```

### Phase 3: Journey and Documentation

```forge-task
{
  "id": "SOLO-3",
  "title": "Verify and document solo journeys",
  "description": "Add deterministic browser journeys through solo Classic and Ultimate, including both starting choices, and document solo setup and leaderboard exclusion. Check that the existing two-player path remains reachable.",
  "ownerAgent": "qa-engineer",
  "dependencies": ["SOLO-2"],
  "expectedOutputs": ["tests/solo.spec.ts", "README.md"],
  "validationCommands": ["npm run test:e2e -- tests/solo.spec.ts"],
  "contract": {
    "version": 2,
    "kind": "implementation",
    "requirements": [],
    "requirementRefs": ["docs/features/solo-play.md#SOLO-FR-01", "docs/features/solo-play.md#SOLO-FR-03", "docs/features/solo-play.md#SOLO-FR-04", "docs/features/solo-play.md#SOLO-FR-05"],
    "acceptanceCriteria": ["Playwright runs non-skipped journeys for both modes and starting choices using the UI and deterministic timing", "README explains solo setup and that solo results are not recorded", "The two-player start path remains available"],
    "constraints": ["Use seeded bombs and fake clock; do not write local storage directly"],
    "constraintRefs": [],
    "references": ["docs/features/gameplay-core.md#6. Testing Strategy"]
  }
}
```

## 10. Testing Strategy

Use focused Vitest strategy and component tests, App-level persistence tests, and Playwright journeys driven by accessible UI with seeded bombs and controlled timers. Cover legal moves, tactical decisions, both first-player choices, pending bombs, input locking, quit, rematch, and the unchanged two-player path.

## 11. Rollback Considerations

Revert the solo strategy, UI wiring, tests and documentation together. No migration or ledger rollback is required. Existing two-player tests verify the rollback boundary.

## 12. Acceptance Criteria

1. A human can select either game mode and either starting player against a local computer.
2. The computer makes legal, reasonably challenging moves after the existing bomb sequence and cannot be overridden by human board input.
3. Solo play does not change leaderboard records or remembered two-player aliases; quit and rematch work.
4. Existing accessibility, effects and two-player behavior remain intact, with focused automated and browser coverage.

## 13. Open Questions

| # | Question | Default Assumption |
|---|----------|--------------------|
| 1 | How should ties between equally ranked computer moves be broken? | Use a deterministic ordering that does not consume bomb RNG. |
