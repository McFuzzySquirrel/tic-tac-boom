# Selector contract

> Load when choosing a locator or when a journey breaks after a markup change.

Prefer, in order:

1. `getByRole` with the visible accessible name ("Start match", "Quit match", "Leaderboard").
2. `getByLabel` for the alias fields and the leaderboard file input.
3. `getByText` for outcome labels ("KA-BOOM", "FIZZLE", "wins").
4. Stable data attributes only for state that has no text: `data-motion`, `data-testid="cell-4"`.

## Board cells

Cells are addressed 0-8 row-major and expose a stable `data-testid="cell-<n>"` plus an accessible name such as "Row 1, column 2, empty". Assert placement by cell name, not by CSS class.

## Things that must stay stable

- Button names used by journeys: Start match, Rematch, Change players, Quit match, Keep playing, Export, Import, Reset leaderboard, Delete.
- Labels: Player 1 (X), Player 2 (O), Leaderboard file.
- Outcome text: KA-BOOM, FIZZLE, and the winner banner containing the alias.

If a rename is unavoidable then update the selector contract and every spec in the same task.
