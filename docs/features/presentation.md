# Feature: Presentation

## Traceability

| Canonical ID | Owner / Source Link | Relationship |
|--------------|---------------------|--------------|
| US-02 | [Vision](../PRD.md#US-02) | participates |
| US-05 | [Vision](../PRD.md#US-05) | participates |
| FX-FR-01 … FX-FR-07 | This feature | owns |
| PRD-NFR-01, PRD-NFR-02 | [Vision](../PRD.md#7. Non-Functional Requirements) | constrained by |
| PRD-ACC-05, PRD-ACC-06 | [Vision](../PRD.md#9. Accessibility) | constrained by |

**PRD:** [docs/PRD.md](../PRD.md)

---

## 1. Feature Overview

**Feature Name:** Presentation
**ID Prefix:** FX
**Summary:** The cartoon skin and the theatre of the twist: chunky marks, a bomb with a burning fuse, a "KA-BOOM" burst with screen shake, celebration on a win, five synthesized sound cues, a remembered mute toggle, and a reduced-motion path that keeps every piece of information visible.
**Dependencies:** Gameplay Core, Leaderboard
**Priority:** Must

Gameplay Core decides what happens; this feature decides how it lands. No rule, timing of a turn, or stored value may change here.

---

## 2. User Stories

| ID | As a... | I want to... | So that... | Priority |
|----|---------|-------------|-----------|----------|
| FX-US-01 | couch player | a loud cartoon board with a proper bomb | the game feels like an event, not a spreadsheet | Must |
| FX-US-02 | couch player | a fuse, a burst and a fizzle I can see and hear | I understand a bomb without reading anything | Must |
| FX-US-03 | host with a phone | a mute toggle that stays muted | the device behaves in a quiet room | Must |
| FX-US-04 | motion-sensitive player | no shake or bouncing when I ask for less motion | I can play comfortably | Must |

---

## 3. Functional Requirements

```forge-requirement
{"id":"FX-FR-01","kind":"requirement","text":"Apply one cartoon visual language across the start, match and leaderboard screens: saturated palette, heavy rounded typography from the system font stack, chunky X and O marks with dark outlines, a round bomb with a sparking fuse, a grid frame, and the leader marked with a crown as well as colour."}
```

```forge-requirement
{"id":"FX-FR-02","kind":"requirement","text":"Animate a placement with a 200ms squash-and-stretch scale, and a win with a line highlight plus a celebration of no more than 600ms. Animations may not block the next input beyond their own duration and must be skippable under reduced motion."}
```

```forge-requirement
{"id":"FX-FR-03","kind":"requirement","text":"Sequence a detonation as a glowing target square, a rising fuse of 900ms, and a 400ms burst with screen shake and a KA-BOOM label, or a fizzle puff with a visible FIZZLE label. Keep the board locked from roll until the sequence ends, keep the whole sequence at or under 1.4 seconds, and never alter the outcome the engine already fixed."}
```

```forge-requirement
{"id":"FX-FR-04","kind":"requirement","text":"Synthesize five cues with the Web Audio API and no audio files: placement blip, rising fuse, filtered-noise boom, hissing fizzle, and a short three-note win fanfare. Resume the audio context on the first user gesture and degrade silently when audio is unavailable."}
```

```forge-requirement
{"id":"FX-FR-05","kind":"requirement","text":"Show a mute toggle on the match screen with an accessible pressed state, default to unmuted, persist the choice in tictacboom.settings.v1, and apply it immediately to every cue including the fuse in progress."}
```

```forge-requirement
{"id":"FX-FR-06","kind":"requirement","text":"Under prefers-reduced-motion disable screen shake, particle bursts and scaling celebrations, cap transitions at 150ms, shorten the bomb telegraph to a static 250ms highlight, and keep the FIZZLE label and all turn information visible."}
```

```forge-requirement
{"id":"FX-FR-07","kind":"requirement","text":"Animate only transform, opacity and filter; do not animate width, height, top, left, margin or other layout properties, and do not run a JavaScript frame loop for effects."}
```

| ID | Priority |
|----|----------|
| FX-FR-01 | Must |
| FX-FR-02 | Must |
| FX-FR-03 | Must |
| FX-FR-04 | Must |
| FX-FR-05 | Must |
| FX-FR-06 | Must |
| FX-FR-07 | Must |

---

## 4. UI / Interaction Design

**Visual language.** A warm paper background with a chunky dark grid. X is a crayon-stroke cross, O a thick ring, both with a dark outline and a slight rotation so they read as hand-drawn. The bomb is a round black body with a highlighted rim and a fuse that ends in a spark. The leaderboard crown is a filled shape with a text label in its accessible name. Buttons use the same outline weight as the grid; destructive actions use a red fill with dark text that still clears contrast.

**Palette and contrast.** Tokens live in `src/styles/theme.css` and are the only source of colour. Every text/background pair is chosen to clear 4.5:1 before animation; the leader row and the active player use both a fill and a shape/label cue.

**Placement.** A mark scales from 0.8 to 1.05 and settles at 1 over 200ms, with a soft drop shadow that does not move layout. Occupied squares do not replay the animation. The status line updates before the animation finishes.

**Detonation.** On roll, the target square gets a pulsing outline and a spark; the fuse audio rises for 900ms; the burst runs 400ms with a two-step horizontal shake of the board container plus a KA-BOOM label. The marked cell empties exactly when the burst starts, never before. A fizzle shows a small grey puff and the FIZZLE label for 400ms. All timings are JS timers in one sequence component so tests can advance them with fake clocks; CSS animations do not decide when the engine commits.

**Win.** The winning line gains a highlight that travels across the three cells, followed by the win fanfare and a celebration banner with the winner's alias. Rematch clears all transient classes.

**Audio.** Each cue is short (under 500ms) and mono. The fuse is a rising sine sweep, the boom a low noise burst with a fast decay, the fizzle a high-passed hiss, the placement a two-tone blip, the fanfare three ascending notes. Volumes are balanced so the boom is the loudest and the placement the quietest; no cue loops.

**Mute.** A speaker button sits beside Quit match, labelled "Mute sound" or "Unmute sound" with `aria-pressed`. Toggling during the fuse silences it immediately. The setting survives reloads and is independent of the ledger.

**Reduced motion.** Queried through `matchMedia("(prefers-reduced-motion: reduce)")` and re-evaluated when it changes. The board exposes `data-motion="reduced"` for testing. The target highlight and FIZZLE label remain; shake, particles and scale are removed; the win shows a static banner.

**Assets.** Everything is inline SVG or CSS. No remote fonts, images or audio files, and no new runtime package.

---

## 5. Implementation Tasks

### Phase 1: Visual Identity

```forge-task
{
  "id": "FX-1",
  "title": "Apply the cartoon theme and add a board preview",
  "description": "Create the theme tokens and cartoon visuals: palette, spacing, outlines, chunky X and O marks, bomb with fuse, board frame, buttons and leader crown. Apply them through classes on the start, match and leaderboard screens without changing behaviour. Add a development-only board preview reachable solely with ?preview=board that shows a filled board with an X, an O, a bomb mid-fuse and a fizzle puff for visual review. Use the system font stack and inline SVG or CSS only. Do not add animation, audio or reduced-motion behaviour.",
  "ownerAgent": "presentation-engineer",
  "dependencies": ["LB-2"],
  "expectedOutputs": ["src/styles/theme.css", "src/ui/Mark.tsx", "src/ui/Board.tsx", "src/ui/BoardPreview.tsx", "src/ui/BoardPreview.test.tsx", "src/ui/StartScreen.tsx", "src/ui/MatchScreen.tsx", "src/ui/LeaderboardScreen.tsx", "src/App.tsx"],
  "validationCommands": ["npm test -- src/ui/BoardPreview.test.tsx", "npm run typecheck", "npm run build"],
  "contract": {
    "version": 2,
    "kind": "implementation",
    "requirements": [],
    "requirementRefs": ["docs/features/presentation.md#FX-FR-01", "docs/PRD.md#PRD-ACC-03", "docs/PRD.md#PRD-NFR-02"],
    "acceptanceCriteria": [
      "Every screen uses theme tokens for colour and no inline palette values remain",
      "The preview renders nine squares, an X, an O, a bomb with fuse and a fizzle puff, and is reachable only with ?preview=board in a development build",
      "No font, image or audio is loaded from a remote URL",
      "The crown has an accessible text name and the active-player style is not colour alone"
    ],
    "constraints": ["No external assets or icon packages", "Preview route must not appear in a production build"],
    "constraintRefs": [],
    "references": ["docs/features/presentation.md#4. UI / Interaction Design"]
  }
}
```

### Phase 2: Motion and Sound

```forge-task
{
  "id": "FX-2",
  "title": "Animate placement and winning line with reduced motion",
  "description": "Add the placement squash-and-stretch and the winning-line highlight and celebration, with class cleanup on animation end and on rematch. Read prefers-reduced-motion through matchMedia, keep it reactive to changes, and in reduced mode remove scaling and celebration motion while leaving a static winner banner and the highlighted line. Animate only transform, opacity and filter, and expose data-motion on the board. Do not time the bomb sequence or touch audio.",
  "ownerAgent": "presentation-engineer",
  "dependencies": ["FX-1"],
  "expectedOutputs": ["src/styles/motion.css", "src/ui/Board.tsx", "src/ui/MatchScreen.tsx", "src/ui/motion.test.tsx"],
  "validationCommands": ["npm test -- src/ui/motion.test.tsx", "npm run typecheck"],
  "contract": {
    "version": 2,
    "kind": "implementation",
    "requirements": [],
    "requirementRefs": ["docs/features/presentation.md#FX-FR-02", "docs/features/presentation.md#FX-FR-06", "docs/features/presentation.md#FX-FR-07", "docs/PRD.md#PRD-ACC-06", "docs/PRD.md#PRD-NFR-01"],
    "acceptanceCriteria": [
      "A placement applies the squash class and removes it after the animation end event",
      "A win highlights exactly the three winning cells and shows the winner banner",
      "With reduced motion emulated, data-motion is reduced, no shake or scale class is applied, and the winner banner and line highlight still render",
      "Rematch clears placement, win and celebration classes",
      "motion.css animates only transform, opacity and filter"
    ],
    "constraints": ["No JavaScript animation loop", "Media-query changes are observed without a page reload"],
    "constraintRefs": [],
    "references": ["docs/features/presentation.md#FX-FR-02"]
  }
}
```

```forge-task
{
  "id": "FX-3",
  "title": "Sequence the bomb telegraph and burst",
  "description": "Replace the immediate commit of a pending bomb with one timed sequence: highlight the target, run the 900ms fuse, commit the engine's fixed outcome at the burst start, show a 400ms burst with KA-BOOM or a fizzle puff with FIZZLE, and unlock input only after the sequence ends. Keep the whole sequence at or under 1.4 seconds, drive it with JS timers in one component so fake clocks control it, cancel cleanly on unmount or quit, and under reduced motion use a static 250ms highlight with no shake or particles. Do not compute outcomes or change the board yourself.",
  "ownerAgent": "presentation-engineer",
  "dependencies": ["FX-2"],
  "expectedOutputs": ["src/ui/BombSequence.tsx", "src/ui/BombSequence.test.tsx", "src/ui/MatchScreen.tsx"],
  "validationCommands": ["npm test -- src/ui/BombSequence.test.tsx", "npm run typecheck"],
  "contract": {
    "version": 2,
    "kind": "implementation",
    "requirements": [],
    "requirementRefs": ["docs/features/presentation.md#FX-FR-03", "docs/features/presentation.md#FX-FR-06", "docs/PRD.md#PRD-ACC-05", "docs/PRD.md#PRD-ACC-06"],
    "acceptanceCriteria": [
      "Advancing the fake clock by 900ms commits the pending bomb exactly once and not before the boundary",
      "The board stays locked from roll until the sequence ends, then accepts a placement",
      "A hit shows KA-BOOM at burst start while a fizzle shows the FIZZLE label for its full duration",
      "Under reduced motion the highlight lasts 250ms, no shake class appears, and the FIZZLE label remains",
      "Quitting during a sequence clears every timer and produces no commit afterwards"
    ],
    "constraints": ["The sequence reads outcome and target from the engine and never recalculates them", "No CSS animation governs when the engine commits"],
    "constraintRefs": [],
    "references": ["docs/features/gameplay-core.md#GAME-FR-05"]
  }
}
```

```forge-task
{
  "id": "FX-4",
  "title": "Synthesize sound cues and persist the mute toggle",
  "description": "Implement the Web Audio cue engine with placement, fuse, boom, fizzle and win fanfare, created lazily, resumed on the first user gesture, and silent when the API is unavailable. Add the mute toggle beside Quit match with an accessible pressed state, persist it in tictacboom.settings.v1, apply it immediately including a fuse already playing, and default to unmuted. Keep all cues under 500ms with the boom loudest and placement quietest. Do not reference audio files or remote media.",
  "ownerAgent": "presentation-engineer",
  "dependencies": ["FX-3"],
  "expectedOutputs": ["src/audio/audio.ts", "src/audio/audio.test.ts", "src/ui/MuteToggle.tsx", "src/ui/MuteToggle.test.tsx", "src/ui/MatchScreen.tsx"],
  "validationCommands": ["npm test -- src/audio/audio.test.ts src/ui/MuteToggle.test.tsx", "npm run typecheck"],
  "contract": {
    "version": 2,
    "kind": "implementation",
    "requirements": [],
    "requirementRefs": ["docs/features/presentation.md#FX-FR-04", "docs/features/presentation.md#FX-FR-05", "docs/PRD.md#PRD-ACC-05", "docs/PRD.md#PRD-NFR-02"],
    "acceptanceCriteria": [
      "Each of the five cues schedules its own nodes and returns without throwing when the context is suspended",
      "Placement, fuse, boom, fizzle and fanfare are wired to their gameplay events exactly once per event",
      "Toggling mute stops an in-progress fuse, suppresses later cues and survives a reload through the settings key",
      "The toggle exposes aria-pressed and an accessible name that flips between mute and unmute",
      "No audio file, URL or remote request is used"
    ],
    "constraints": ["Never create an AudioContext before a user gesture", "Audio failure must not surface an error to the player"],
    "constraintRefs": ["docs/PRD.md#PRD-CON-01"],
    "references": ["docs/features/presentation.md#4. UI / Interaction Design"]
  }
}
```

### Phase 3: Verification and Review

```forge-task
{
  "id": "FX-5",
  "title": "Verify motion, sound and mute in a browser",
  "description": "Add a Playwright journey for presentation: with reduced motion emulated, assert data-motion, the 250ms telegraph, a visible FIZZLE label and the absence of shake; with motion allowed, use the page clock to assert the board unlocks only after the bomb sequence; toggle mute, reload and assert the state persists with no console errors. Keep assertions on observable state and labels rather than pixel comparison. Do not re-test leaderboard file handling.",
  "ownerAgent": "qa-engineer",
  "dependencies": ["FX-4"],
  "expectedOutputs": ["tests/presentation.spec.ts"],
  "validationCommands": ["npx playwright install chromium", "npm run test:e2e -- tests/presentation.spec.ts"],
  "contract": {
    "version": 2,
    "kind": "implementation",
    "requirements": [],
    "requirementRefs": ["docs/features/presentation.md#FX-FR-03", "docs/features/presentation.md#FX-FR-05", "docs/features/presentation.md#FX-FR-06", "docs/PRD.md#PRD-ACC-06"],
    "acceptanceCriteria": [
      "Reduced-motion emulation sets data-motion to reduced, shows the target highlight and FIZZLE label, and applies no shake class",
      "With the clock advanced, placement is refused during the fuse and accepted after the sequence",
      "Mute persists across a reload and the toggle's accessible name reflects the state",
      "The journey finishes with no console errors or failed network requests for audio or fonts"
    ],
    "constraints": ["Use Playwright clock control instead of real waits for sequence timing", "Do not assert specific colours or pixels"],
    "constraintRefs": [],
    "references": ["docs/features/presentation.md#4. UI / Interaction Design"]
  }
}
```

```forge-task
{
  "id": "FX-REVIEW",
  "title": "Review the finished game with a pair of players",
  "description": "Perform this review against the running system, in order:\n1. Run npm install and npm run dev, then open the app at a 390x844 viewport and at a desktop viewport.\n2. Start a match with two new aliases and play until at least one detonation and one fizzle have occurred; confirm the target glows, the fuse is audible, the burst shakes, and the fizzle is both labeled and audible.\n3. With sound on, mute during a fuse, reload, and confirm silence persists and the toggle reflects it; unmute afterwards.\n4. Emulate prefers-reduced-motion in the browser, replay a detonation, and confirm there is no shake, the telegraph is shorter, and the FIZZLE label and turn status remain visible.\n5. Complete a match with the keyboard only, then export the leaderboard, reset it, import the file, and confirm the rows and counters return.\n6. Inspect the visible contrast, the 44px targets, the leader crown, and the empty leaderboard state.\n7. Record the observed browser, viewport, detonation count, export filename, any mismatch, and a yes or no for each acceptance criterion in the review notes; do not approve if any criterion fails.",
  "dependencies": ["FX-5", "LB-5"],
  "expectedOutputs": [],
  "validationCommands": [],
  "contract": {
    "version": 2,
    "kind": "human-review",
    "requirements": [],
    "requirementRefs": ["docs/features/presentation.md#FX-FR-01", "docs/features/presentation.md#FX-FR-03", "docs/features/presentation.md#FX-FR-05", "docs/features/presentation.md#FX-FR-06", "docs/PRD.md#PRD-ACC-05"],
    "acceptanceCriteria": [
      "The reviewer completed the primary journey on phone and desktop viewports against the running app",
      "A detonation shows a glowing target, audible fuse, burst and KA-BOOM, and a fizzle is audible and visibly labeled",
      "Mute survives a reload, and reduced motion removes shake while keeping all information visible",
      "A keyboard-only match and a leaderboard export, reset and import round-trip both succeed",
      "The review notes record browser, viewport, detonation count, export filename and a pass or fail per criterion"
    ],
    "constraints": ["Review the running system, not screenshots alone", "Do not approve with a standing visual or control defect"],
    "constraintRefs": [],
    "references": ["docs/features/presentation.md#4. UI / Interaction Design", "docs/PRD.md#9. Accessibility"],
    "reviewFile": "docs/reviews/final-play-review.json"
  }
}
```

---

## 6. Testing Strategy

| Level | Scope | Approach |
|-------|-------|----------|
| Unit | cue scheduling and mute persistence | Vitest with a stubbed AudioContext and fake storage |
| Component | placement and win classes, bomb timer sequence, reduced-motion branch, mute toggle | Testing Library with fake timers and an emulated media query |
| End-to-end | telegraph, input lock, fizzle label, mute reload, reduced motion | Playwright with clock control, reduced-motion emulation and console-error capture |
| Human review | look, sound, feel, keyboard and file journey | The ordered checklist in FX-REVIEW |

Key test scenarios:

1. The engine commits a bomb only at the burst boundary, never during the fuse.
2. A fizzle is visible as a label as well as audible.
3. Mute persists after reload and silences a fuse in progress.
4. Reduced motion keeps the target highlight and fizzle label but removes shake.
5. No remote font, image or audio request appears in the network log.

---

## 7. Acceptance Criteria

1. Every screen shares the cartoon theme with no remote assets.
2. Placement, win, detonation and fizzle each have a visible and, when unmuted, audible treatment.
3. The bomb sequence never exceeds 1.4 seconds and never changes the engine's outcome.
4. Mute survives reloads; reduced motion removes shake and scaling while preserving information.
5. The human review passes on phone and desktop with the full journey exercised.

---

## 8. Open Questions

| # | Question | Default Assumption |
|---|----------|--------------------|
| 1 | Is the synthesized sound style acceptable? | Yes; it is reviewed in FX-REVIEW and can be retuned without changing gameplay |
| 2 | Does the theme need dark mode? | No; one cartoon light theme in v1 |
| 3 | Are animations interruptible by quitting? | Yes; quitting cancels timers and removes transient classes |
| 4 | Is a fuse visible for a fizzle? | Yes, the same fuse precedes it; only the burst differs |
