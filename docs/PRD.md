# PRD: Tic Tac Boom

## 1. Overview

**Product Name:** Tic Tac Boom
**Summary:** A browser-based tic-tac-toe game for two people sharing one device or one person playing a local computer opponent. Between turns a random bomb can erase a mark or fizzle in an empty square, and a local leaderboard tracks aliases across two-player matches and travels between devices as a JSON file.
**Target Platform:** Current desktop and mobile browsers; a static web build with no backend.
**Key Constraints:** No accounts, no network calls, no telemetry; all state lives in browser local storage and in files the player explicitly exports. English only.
**Historical Sources:** [docs/IDEA.md](IDEA.md) (sharpened through a grilling session). The planning documents are not execution inputs.

---

## 2. Version History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-12-09 | forge-build-prd | Initial PRD authored from docs/IDEA.md |

---

## 3. Goals and Non-Goals

### 3.1 Goals

- A match starts in under ten seconds with the required alias or aliases and no sign-up.
- The bomb twist is understood from play alone: a mark disappears, or a bomb visibly fizzles, without anyone explaining a rulebook.
- Rivalry persists: every finished two-player match updates a per-alias record that survives reloads and can be carried to another device as a file.
- The presentation is loud and cartoonish, and the whole game remains playable with sound off and motion reduced.

### 3.2 Non-Goals

- Networked or online play, accounts, cloud sync.
- An external AI service or networked computer opponent.
- Undo.
- Bomb variants: blast radius, line-wipe, player-placed bombs, escalating odds.
- Leaderboard merge or rename, and any per-game history view.
- Ambient music.
- Native app packaging or any server component.

### 3.3 Shared Stories

```forge-requirement
{"id":"US-01","kind":"story","text":"As a player, I want to begin a match with the required alias or aliases in seconds so that nothing stands between us and the first turn."}
```

```forge-requirement
{"id":"US-02","kind":"story","text":"As a player, I want the bomb to visibly interrupt the board so that the twist is understood without a rulebook."}
```

```forge-requirement
{"id":"US-03","kind":"story","text":"As a player, I want the leaderboard to remember every finished two-player match per alias so that repeated games build a rivalry."}
```

```forge-requirement
{"id":"US-04","kind":"story","text":"As a player, I want to export and restore the leaderboard as a file so that records survive a cleared browser and move to another device."}
```

```forge-requirement
{"id":"US-05","kind":"story","text":"As a sound-sensitive or motion-sensitive player, I want mute and reduced-motion support so that I can play the full game comfortably."}
```

---

## 4. Personas

| Persona | Description | Key Needs |
|---------|-------------|-----------|
| Couch pair | Two friends or family members sharing a laptop or phone in the same room. | Instant start, readable board, short rounds, a reason for a rematch. |
| Host with a phone | One person owns the device and the leaderboard, and plays with guests. | Remembered names, a board that does not get polluted by abandoned games, easy backup. |
| Solo player | One person playing without another person present. | A capable offline opponent, a choice of who starts, and no effect on shared player records. |
| Competitive duo | Two people who play repeatedly and compare records. | Fair ranking, clear stats, portability of the record between devices. |

---

## 5. Research Findings

- No external user research was conducted. Product decisions were settled in a structured grilling session, recorded in `docs/IDEA.md`.
- Package versions in Section 6.1 were verified against the npm registry on 2026-12-09.
- The 25% bomb chance is a starting hypothesis, not a measured optimum; it is exposed as one constant and revisited after playtesting.
- The visual identity cannot be settled in prose; it is produced as a themed preview screen and judged in the final human review.

---

## 6. Technical Architecture

### 6.1 Technology Stack

| Technology | Version | Role |
|------------|---------|------|
| React | 19.3.1 | UI components and view state |
| React DOM | 19.3.1 | Browser rendering |
| TypeScript | 7.0.2 | Type-safe source |
| Vite | 8.4.2 | Dev server and static production build |
| Vitest | 5.1.2 | Unit and component tests |
| jsdom | 31.0.1 | DOM environment for Vitest |
| @testing-library/react | 16.3.3 | Component interaction tests |
| @testing-library/user-event | 14.6.14 | Realistic keyboard and pointer input in tests |
| @vitejs/plugin-react | 6.3.1 | React support in Vite |
| Playwright | 1.65.2 | Browser end-to-end tests |
| @types/react / @types/react-dom | 19.3.3 / 19.3.0 | Type definitions |
| @types/node | 26.6.11 | Node types for build tooling |

No other runtime dependency is added without approval. There is no CSS framework, router, state library or game engine; effects use CSS transitions and inline SVG.

```forge-requirement
{"id":"PRD-CON-01","kind":"constraint","text":"Use React 19.3.1, TypeScript 7.0.2, Vite 8.4.2, Vitest 5.1.2 and Playwright 1.65.2 at the versions in Section 6.1; add no runtime dependency beyond React and React DOM without explicit approval."}
```

```forge-requirement
{"id":"PRD-CON-02","kind":"constraint","text":"Ship a static single-page build with no server, router or remote API; navigation is in-memory view state owned by src/App.tsx."}
```

```forge-requirement
{"id":"PRD-CON-03","kind":"constraint","text":"Leaderboard files use the versioned JSON contract in Section 6.3 with schemaVersion 1; unsupported versions are rejected, never migrated silently."}
```

```forge-requirement
{"id":"PRD-CON-04","kind":"constraint","text":"The interface is English-only for v1; no localization framework is introduced."}
```

### 6.2 Project Structure

```text
index.html
playwright.config.ts
vite.config.ts
src/
  main.tsx              composition root
  App.tsx               view switch: start | match | leaderboard | dev preview
  game/board.ts         3x3 board, placement, win and draw detection
  game/bomb.ts          detonation target selection and outcome
  game/rng.ts           random source, seeded only for tests
  game/match.ts         match state machine and turn sequencing
  leaderboard/model.ts  sorting, win rate, derived rows
  leaderboard/store.ts  local storage ledger, alias slots, stats application
  leaderboard/io.ts     export serialization and import validation
  ui/*.tsx              screens and controls
  audio/audio.ts        synthesized cues and mute persistence
  styles/*.css          theme and motion
tests/*.spec.ts         Playwright journeys
```

### 6.3 Key Interfaces

```ts
type Mark = "X" | "O";
type Cell = Mark | null;

interface BombEvent {
  square: number;              // 0-8, row-major
  outcome: "hit" | "fizzle";
  mark?: Mark;                 // present only when outcome is "hit"
}

interface PlayerBombStats { blownUp: number; survived: number }

interface MatchResult {
  aliasX: string;
  aliasO: string;
  outcome: "X" | "O" | "draw";
  detonations: BombEvent[];
  bombStats: { X: PlayerBombStats; O: PlayerBombStats };
}

interface LedgerEntry {
  name: string;                // display spelling, first seen
  plays: number;
  wins: number;
  draws: number;
  losses: number;
  blownUp: number;
  bombsSurvived: number;
}

interface LeaderboardFile {
  schemaVersion: 1;
  exportedAt: string;          // ISO-8601
  aliases: LedgerEntry[];
}
```

Local storage keys: `tictacboom.ledger.v1` holds `{schemaVersion: 1, aliases: LedgerEntry[], slots: {X: string, O: string}}`; `tictacboom.settings.v1` holds `{muted: boolean}`. The ledger stores no match history, only two-player aggregates. Solo setup and results do not alter it.

### 6.4 Views and Composition

`src/main.tsx` mounts `src/App.tsx`, which owns the active view (`start`, `match`, `leaderboard`, plus a development-only `board-preview`). Starting a two-player match passes two validated aliases into the selected match screen; finishing it hands a `MatchResult` to the ledger store before the end screen appears. Solo matches pass one human alias and a selected mark; the built-in computer uses pure strategy over the existing match rules. Solo results are not recorded. The leaderboard is reachable from the start and end screens, never from an active match.

### 6.5 Randomness

Production uses `Math.random`. A seeded PRNG is selected only when the URL carries `?seed=<integer>`, so Playwright can reproduce bomb sequences; no in-game control exposes the seed.

---

## 7. Non-Functional Requirements

| ID | Area | Priority |
|----|------|----------|
| PRD-NFR-01 | Animation performance | Must |
| PRD-NFR-02 | Offline and zero-network | Must |

```forge-requirement
{"id":"PRD-NFR-01","kind":"requirement","text":"Animations run at 60fps on a mid-range phone: animate only transform, opacity and filter; no layout-triggering properties; the initial load is under one second on broadband."}
```

```forge-requirement
{"id":"PRD-NFR-02","kind":"requirement","text":"After the first load the game makes zero outbound network requests: no remote fonts, images, audio files, analytics or error reporting. All assets are bundled or generated in code."}
```

---

## 8. Security and Privacy

| ID | Area | Priority |
|----|------|----------|
| PRD-SEC-01 | Data handling | Must |
| PRD-SEC-02 | Untrusted import | Must |

```forge-requirement
{"id":"PRD-SEC-01","kind":"requirement","text":"Collect no personal data beyond the aliases a player types; store them only in this browser's local storage; transmit nothing off the device. Export happens only when the player asks."}
```

```forge-requirement
{"id":"PRD-SEC-02","kind":"requirement","text":"Treat imported leaderboard files as untrusted: parse as data only, enforce the Section 6.3 shape and the size/count limits in the leaderboard feature, and leave stored data untouched when validation fails."}
```

---

## 9. Accessibility

| ID | Area | Priority |
|----|------|----------|
| PRD-ACC-01 | Keyboard operation | Must |
| PRD-ACC-02 | Focus visibility | Must |
| PRD-ACC-03 | Contrast | Must |
| PRD-ACC-04 | Touch targets | Must |
| PRD-ACC-05 | Sound-independent cues | Must |
| PRD-ACC-06 | Reduced motion | Must |

```forge-requirement
{"id":"PRD-ACC-01","kind":"requirement","text":"A full match, including alias entry, placement, bomb resolution, quit confirmation and rematch, is completable using only the keyboard."}
```

```forge-requirement
{"id":"PRD-ACC-02","kind":"requirement","text":"Every interactive control shows a visible focus indicator and follows a logical focus order; the board uses roving focus with arrow keys and Enter or Space to place."}
```

```forge-requirement
{"id":"PRD-ACC-03","kind":"requirement","text":"All text meets WCAG 2.1 AA contrast of at least 4.5:1 against its background, including text over the cartoon palette."}
```

```forge-requirement
{"id":"PRD-ACC-04","kind":"requirement","text":"Every interactive target is at least 44 by 44 CSS pixels on a phone viewport, with at least 8 pixels between adjacent board targets where space allows."}
```

```forge-requirement
{"id":"PRD-ACC-05","kind":"requirement","text":"Every audio cue has a visible counterpart: detonation and fizzle are labeled on the board, mute state is shown, and the win has an on-screen announcement."}
```

```forge-requirement
{"id":"PRD-ACC-06","kind":"requirement","text":"Honour prefers-reduced-motion: disable screen shake, particle bursts and scaling celebrations, cap transitions at 150ms, and shorten the bomb telegraph to 250ms without removing the target highlight."}
```

---

## 10. System States / Lifecycle

- **App views:** start (two-player or solo setup), match, leaderboard; the development-only board preview is reachable solely with `?preview=board` in a dev build.
- **Match phases:** setup (one or two aliases) → awaiting placement → bomb telegraph → bomb resolution → placement → win/draw check → finished. The first turn has no bomb phase.
- **Match end:** a two-player result is written to the ledger exactly once; a solo result is not recorded. The end screen offers rematch, change players, and leaderboard.
- **Abandonment:** quitting or reloading mid-match discards it; a confirm dialog guards the quit action.
- **Storage failure:** if local storage is unavailable or full, play continues and a dismissible notice says records will not be saved.
- **Corrupt or newer stored ledger:** the app starts with an empty board and shows a non-blocking notice instead of crashing; exported files remain the backup.

---

## 11. Analytics / Success Metrics

| Metric | Target | Measurement Method |
|--------|--------|--------------------|
| Start-to-first-turn time | Under 10 seconds for a new pair | Timed observation in the final human review |
| Bomb legibility | New players explain the rule unaided after one match | Human review observation |
| Rematch signal | At least one pair starts another match unprompted | Human review observation |
| Phone playability | A full match completes one-handed on a 390x844 viewport | Human review and Playwright viewport check |
| Record round-trip | Export, reset, import restores identical stats | Playwright journey and review |

No analytics instrumentation is added; these are measured by people, not telemetry.

---

## 12. Dependencies and Risks

### 12.1 Dependencies

- Browser APIs: local storage, File and Blob download, Web Audio, CSS media queries for reduced motion.
- Node and npm for the build; Playwright Chromium for end-to-end tests.
- No external services, credentials or network endpoints.

### 12.2 Risks

| Risk | Impact | Mitigation |
|------|--------|------------|
| Web Audio blocked before a user gesture | Silent first sounds | Create or resume the audio context on the Start match click; sounds degrade silently if unavailable |
| Local storage unavailable, full or cleared | Record loss | Notice on failure; export is the documented backup and survives storage clearing |
| Random bombs feel unfair | Twist rejected | Fixed 25% constant, bomb-free first turn, win checked before any later bomb; tune after playtest |
| Animation jank on low-end phones | Poor feel | Transform/opacity-only animations and a reduced-motion path |
| Imported file drifts from schema | Wrong stats or crash | Strict validation with preview, atomic replace, explicit rejection messages |
| Cartoon direction reads as childish or messy | Taste failure | Themed preview screen and an explicit visual review before release |
| Timer-dependent tests flake | Unreliable CI | Fake timers in unit tests; animation-independent assertions in Playwright |

---

## 13. Future Considerations

- Bomb variants: blast radius, line-wipe, one bomb per player, escalating odds.
- Networked play and shared leaderboards; leaderboard merge and rename; match history.
- Installable PWA with offline caching.
- Additional themes or mark skins.

---

## 14. Features

| # | Feature | File | Dependencies | Priority |
|---|---------|------|-------------|----------|
| 1 | Gameplay Core | [docs/features/gameplay-core.md](features/gameplay-core.md) | None | Must |
| 2 | Leaderboard | [docs/features/leaderboard.md](features/leaderboard.md) | Gameplay Core | Must |
| 3 | Presentation | [docs/features/presentation.md](features/presentation.md) | Gameplay Core, Leaderboard | Must |
| 4 | Ultimate Tic Tac Boom | [docs/features/ultimate-tic-tac-boom.md](features/ultimate-tic-tac-boom.md) | Gameplay Core, Presentation | Must |
| 5 | Solo Play | [docs/features/solo-play.md](features/solo-play.md) | Gameplay Core, Presentation, Ultimate Tic Tac Boom | Must |

### Feature Dependency Graph

```text
Gameplay Core (matches, bombs, aliases, recording)
├── Leaderboard (ranking, management, JSON files)
├── Presentation (cartoon theme, motion, audio; also needs Leaderboard screens)
└── Ultimate Tic Tac Boom (nested-board rules and UI; depends on Gameplay Core and Presentation)
```

---

## 15. Glossary

| Term | Definition |
|------|------------|
| Alias | The display name a player types before a match; identity is case-insensitive |
| Detonation | Any bomb event that fires, whether it removes a mark or fizzles |
| Fizzle | A detonation on an empty square that removes nothing |
| Blown up | Count of a player's own marks removed by bombs |
| Bombs survived | Count of detonations in a player's matches that did not remove one of their marks, including fizzles and hits on the opponent |
| Ledger | The local record of per-alias aggregates and remembered alias slots |
| Telegraph | The glow and fuse animation that precedes a burst |
| Roving focus | Keyboard pattern where arrow keys move focus within the board and Tab leaves it |
| Seed | Test-only integer that makes the bomb sequence reproducible |

---

## 16. Open Questions

| # | Question | Default Assumption |
|---|----------|--------------------|
| 1 | Who starts each match? | X starts; solo players choose whether they or the computer is X |
| 2 | Is X always drawn as X and O as O? | Yes; art may style them but their identity stays X and O |
| 3 | Is 25% the right bomb chance? | Yes for v1; a single constant, revisited after playtest |
| 4 | Are apostrophes allowed in aliases? | No; the agreed character set is letters, digits, space, hyphen and underscore |
| 5 | Where is the game deployed? | Any static host; deployment is outside this PRD's tasks |
| 6 | Which browsers are supported? | Current Chrome, Safari, Firefox and Edge, previous two major versions |
| 7 | What happens to files with an unknown schemaVersion? | Rejected with a readable error; no migration in v1 |
| 8 | What if the player clears site data? | Records are gone; the exported file is the backup |
| 9 | Is sound on by default? | Yes, with a mute toggle whose state persists per device |
| 10 | What does rematch do? | Resets the board with the same aliases, X starts again, and the finished match is already recorded |
