# Tic Tac Boom User Guide

## Who This Is For

This guide is for solo players, two people sharing one browser, and anyone carrying the local leaderboard to another device.

## Before You Begin

Open the live app or a locally served copy. The app requires a current browser with JavaScript and local storage support. No account or sign-in is required.

## Choose a Mode and Start

1. Choose **Two players** or **Play solo**.
2. Enter one 1-16 character alias for solo play, or a distinct alias for each player.
3. Choose **Classic** or **Ultimate**.
4. In solo setup, choose whether you or the computer starts.
5. Select **Start match** or **Start solo game**.

Aliases may use letters, numbers, spaces, hyphens, and underscores. Remembered two-player aliases prefill the start screen after a two-player match.

## Solo Workflow

Choose **Play solo**, enter your alias, and select who starts. You are X if you start; otherwise the computer is X and you play O. The built-in computer uses a deterministic tactical strategy and works offline in either game mode. It respects the existing bomb sequence and only plays after a bomb resolves.

Solo matches do not update the leaderboard or change the aliases remembered for two-player matches. Rematch keeps the same opponent and starting player.

## Classic Workflow

X makes the first placement. Players then alternate, or the computer responds on its turns in solo mode. The first placement is always bomb-free. Before each later turn, the app may roll a bomb with a 25% chance:

- **Hit:** the telegraphed square loses the existing mark and returns it to empty.
- **Fizzle:** the telegraphed square has no mark and is unchanged.

Placement is blocked while the bomb sequence is pending. A placement completing a line ends immediately; a full board with no line is a draw.

## Ultimate Workflow

Ultimate play uses nine nested boards. X chooses any open mini-board for the opening move; in solo play, the computer makes that choice when it starts.

- Players take turns on that mini-board until it is won or filled; in solo play, the computer takes its own turns.
- Once it closes, the next player chooses any remaining open mini-board.
- Winning three mini-boards in a row, column, or diagonal wins the match.
- The match is a draw when all mini-boards are closed without a macro-board win.

Bombs target cells only inside the selected open mini-board. Bomb and mini-board rules do not change the existing 25% roll.

## Match Controls

Use **Quit match** to leave an unfinished match; it produces no leaderboard record. Use **Change players** to return to the start screen with the aliases prefilled. A completed match offers rematch and leaderboard controls.

The same sound, motion, and keyboard behavior are used in both modes.

## Leaderboard

Open the leaderboard from the start or completed-match screen. Each alias shows rank, plays, wins, draws, losses, marks blown up, bombs survived, and win rate.

Winning or drawing a two-player match records the result once. Ultimate and Classic matches contribute to the same alias totals. Solo and abandoned matches are not recorded.

Use **Delete** for one named alias or **Reset leaderboard** to clear every record and remembered alias slot. Both actions require confirmation. Reset does not change the mute setting.

## Export and Import

### Export

Select **Export** to download `tic-tac-boom-leaderboard-YYYY-MM-DD.json`. Keep the file for a backup or transfer it to another device.

### Import

1. Select **Import** and choose a JSON file.
2. Review the alias count and total plays shown in the preview.
3. Confirm **Replace board** or cancel.

Imports are limited to 1 MiB and 500 aliases. The file must use schema version 1 and contain valid names and counters. Invalid files or cancellation leave the current leaderboard unchanged.

## Accessibility and Mobile Use

- The full match flow is available by keyboard.
- Controls provide visible focus and labeled buttons.
- Bomb and fizzle outcomes have visible text as well as animation.
- Use the mute control to disable synthesized sound.
- The interface respects reduced-motion preferences.
- Narrow layouts use stacked leaderboard cards instead of horizontal table scrolling.

## Privacy and Data Handling

Aliases and aggregate records stay in browser local storage. The app does not transmit gameplay data, use accounts, or send analytics. Export is initiated only when requested.

Clearing site data removes the leaderboard and remembered aliases. Export first if the records should be retained.

## Troubleshooting

**The leaderboard is empty after reopening the app:** Browser site data may have been cleared, or storage may be unavailable. Export a backup before clearing site data.

**A storage warning appears during play:** The browser rejected a read or write. The match can continue, but records may not persist until storage is available.

**An import is rejected:** Check that it is a leaderboard export, is not larger than 1 MiB, and contains no unsupported schema version or invalid counters.

**Sound is missing:** Check the mute control and browser audio permission. Game outcomes remain readable without sound.
