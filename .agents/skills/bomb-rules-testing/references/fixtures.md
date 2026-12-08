# Board fixtures

> Load when a test needs a prepared position rather than a game played from an empty board.

Build every fixture through the board builder so the representation can change once:

```ts
const board = replay(["X:4", "O:0", "X:2", "O:6", "X:5"]); // X threatens 3 and 7
```

## Useful positions

| Name | Moves | Purpose |
|------|-------|---------|
| x-wins-row | X:0, O:3, X:1, O:4, X:2 | Winning row after the fifth placement |
| o-wins-diagonal | X:1, O:0, X:4, O:8, X:2, O:6 | Diagonal win; also proves move validation |
| draw-one-left | eight alternating placements leaving square 8 | Draw only after the final placement |
| bomb-on-mark | X:4 then a stub targeting 4 | Removal path without a win in play |
| bomb-on-empty | X:4 then a stub targeting 0 | Fizzle path with no board change |

## Rules

- Never share a mutable board between tests; each fixture builds a fresh object.
- Keep move lists minimal; an extra move hides an ordering bug.
- A fixture that reaches a win must stop before the winning move if the test is about the pre-win state.
