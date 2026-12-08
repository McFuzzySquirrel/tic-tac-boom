---
name: accessible-web-effects
description: "Build Tic Tac Boom motion, bomb theatre, synthesized sound and mute behaviour that stay accessible, asset-free and in sync with the game engine."
---

# Skill: Accessible Web Effects

Use this skill when adding or reviewing animation, the bomb sequence, sound cues, mute or reduced-motion behaviour. The rules and outcomes are already fixed by the engine; effects may only change how those outcomes are perceived.

---

## Process

### Step 1: Fix the time budget first

Load `references/motion-budgets.md` when choosing durations or changing the sequence. Start from the agreed budgets: placement 200ms, win celebration at most 600ms, bomb fuse 900ms with a 400ms burst, whole detonation at most 1.4s, reduced-motion telegraph 250ms.

If a new effect would push the detonation past 1.4s then shorten the fuse first; the burst is what carries the outcome.

**Output:** a one-line timing note in the component or test that names each duration.

### Step 2: Animate only transform, opacity and filter

Attach motion through classes in `src/styles/motion.css`; keep geometry and colour in the theme. If an effect seems to need `width`, `height`, `top` or `left` then animate a transform on a wrapper instead, because layout animation drops frames on phones.

**Output:** CSS rules whose animated properties are limited to the allowed three.

### Step 3: Drive commits with timers, not animation events

Keep one sequence component that sets the target, starts the fuse, commits the engine's pending bomb at the burst boundary, shows the outcome, and then unlocks input. Register cleanup that clears every timer on unmount or quit. If the component unmounts mid-fuse then no commit may happen afterwards.

**Output:** a sequence with exactly one commit call and a cancel path.

### Step 4: Honour reduced motion reactively

Read `matchMedia("(prefers-reduced-motion: reduce)")` and subscribe to changes; if the preference changes while the app is open then switch without a reload. In reduced mode keep the static target highlight, the FIZZLE label and the winner banner, and remove shake, particles and scaling.

**Output:** `data-motion="reduced"` on the board and a test that emulates the preference.

### Step 5: Synthesize cues behind a gesture and a mute gate

Load `references/audio-recipes.md` when adding or retuning a cue. Create the audio context on the Start match gesture, keep every cue under 500ms, and check the mute flag at play time so a fuse already sounding stops immediately.

If the AudioContext is unavailable or suspended then return silently; sound is never a reason to block a turn. Keep the recipe volumes by default; otherwise lower the boom gain for a quiet room.

**Output:** five cues wired to their events plus a persisted mute toggle.

---

## Gotchas

- **Commit tied to `animationend`.** If the CSS animation is skipped or the tab is backgrounded, the bomb never resolves; commit from the timer and use the event only for class cleanup.
- **Mute checked only when scheduling.** A fuse started before mute keeps playing; stop active nodes or gate each scheduled segment on the current flag.
- **AudioContext before a gesture.** Creating it on load leaves it suspended and silent; create or resume it on the Start match click.
- **Reduced motion read once.** A preference change mid-session is ignored; subscribe to the media query.
- **Remote assets creeping in.** A font, sprite or audio file violates the zero-network requirement; use the system font stack and synthesize sound.
- **Layout property animation.** Animating height or top for the burst causes jank and fails the transform-only check.

---

## Validation

After changing effects, verify:

- [ ] `npm test -- src/ui/motion.test.tsx src/ui/BombSequence.test.tsx src/audio/audio.test.ts src/ui/MuteToggle.test.tsx` passes, including the fake-clock boundary at 900ms.
- [ ] `npm run test:e2e -- tests/presentation.spec.ts` passes with reduced motion emulated and with mute persisted across reload.
- [ ] Run this self-check: `grep -nE "transition:|animation:" src/styles/*.css` lists only transform, opacity or filter properties.
- [ ] Confirm the network panel shows no request for a font, image or audio file during a full match.

If a timing test fails, log the sequence timestamps before changing durations; the fake clock usually advanced past a boundary the component did not schedule.
