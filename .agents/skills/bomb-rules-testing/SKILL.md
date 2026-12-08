---
name: bomb-rules-testing
description: "Deterministic test recipes for Tic Tac Boom bomb probability, pending-bomb ordering, win precedence and seeded match journeys."
---

# Skill: Bomb Rules Testing

Use this skill whenever you write or review tests for the bomb roll, turn ordering or a seeded match journey in Tic Tac Boom. It fixes the determinism conventions that the gameplay core and its browser tests depend on.

The engine treats a roll as a detonation when the sampled value is strictly below 0.25; that convention decides every boundary test below.

---

## Process

### Step 1: Replace the random source

Pass a stub RNG into the engine instead of patching `Math.random`. Build the stub as an explicit sequence so each assertion names the value it consumed:

```ts
const rng = sequence([0.0, 0.2499, 0.25, 0.999]);
```

If the module reads `Math.random` internally then refactor it to accept an injected RNG before writing any probability test, because a patched global leaks between tests. If it already accepts a parameter then pass the stub directly. Use a constant stub by default for all-or-nothing cases; otherwise use a sequence so every sampled value is named.

Load `references/rng-boundaries.md` when you need the exact boundary values or a stub that repeats forever.

**Output:** a stub whose consumed values are visible in the test.

### Step 2: Build the position from a fixture

Load `references/fixtures.md` when you need a board with a near-win, a full board, or a mark sitting on a known detonation square. Compose fixtures with the board builders rather than hand-writing nine-element arrays, so a rule change breaks one builder instead of twenty tests.

If the case needs a specific X and O arrangement then express it as a move list and replay it through the engine, which also proves the move path.

**Output:** a board whose contents are obvious at the call site.

### Step 3: Assert the ordering invariants

Cover all four in the match state machine tests:

1. The first placement of a match never rolls.
2. A pending bomb rejects placement until it is committed.
3. Commit applies the hit or fizzle exactly once.
4. A placement that completes a line finishes the match before any later roll.

If a win and a bomb could both happen in one turn then assert that the win wins and the bomb is refused; that is the invariant that prevents stolen victories.

**Output:** one named test per invariant.

### Step 4: Check the counters

Assert the glossary semantics directly: a hit adds one `blownUp` to the mark's owner and one `survived` to the opponent; a fizzle adds one `survived` to both. If a draw and a fizzle occur on the same turn then assert the draw only after the placement, never after the fizzle.

**Output:** a counter table asserted field by field.

### Step 5: Seed the browser journey

Seed the app with `?seed=<integer>` and keep the PRNG pure so the same seed replays on any machine. Enumerate candidate seeds with a short Node script against the same PRNG module; if none yields a detonation within ten turns then widen the search to a few hundred seeds rather than shortening the match. Commit the chosen seed as a constant in the spec and assert at least one visible removal.

**Output:** a Playwright spec whose bomb events are reproducible.

---

## Gotchas

- **Boundary 0.25.** A value of exactly 0.25 does not detonate because the comparison is strict; a test at 0.25 expecting a bomb will fail on a correct engine.
- **A stub that runs out.** Sequences returning `undefined` sample as false and silently disable bombs; make the stub repeat its last value or throw at exhaustion.
- **Stubbing after import.** Patching `Math.random` after the module captured it changes nothing; inject the source or patch before the module loads.
- **Fizzle treated as draw.** A fizzle on the ninth empty square leaves eight marks; only a placement can complete the board and trigger a draw.
- **Wall-clock waits.** A Playwright test that waits on animation duration flakes; install the fake clock before the roll and advance it explicitly.

---

## Validation

After writing or changing these tests, verify:

- [ ] `npm test -- src/game/board.test.ts src/game/bomb.test.ts src/game/rng.test.ts src/game/match.test.ts` reports every test passing with a non-zero executed count.
- [ ] `npm run test:e2e -- tests/game.spec.ts` reports at least one detonation and one removal for the committed seed.
- [ ] Run this self-check: `grep -R "Math.random" src/game tests` shows the production default only in `src/game/rng.ts`.
- [ ] Replaying the same seed three times produces the identical detonation sequence and final board.

If the seeded journey fails to reproduce, the PRNG is not pure; replace any `Date` or counter input with the seed alone.
