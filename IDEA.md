# Project Idea

*Sharpened 2026-12-09 through a grilling session; originally captured 2026-12-08.*

**Tic Tac Boom** is a pass-and-play tic-tac-toe game for two people sharing one
device, with a single twist: bombs. Before most turns a bomb can land on a
random square and blow an existing mark off the board, or fizzle uselessly on an
empty one. Around the game sits a local leaderboard that records each player's
alias and can be exported and imported as a file. It should look and sound like
a cartoon cartoon: chunky marks, a round bomb with a sparking fuse, and a
satisfying "KA-BOOM".

## Problem and audience

Two people in the same room want something to play that starts in seconds,
understands itself without a rulebook, and finishes in a few minutes. It runs in
a browser on a laptop or phone, needs no install, no account, and no network.
The leaderboard turns a casual rematch into a small ongoing rivalry.

## Core rules (settled)

1. The board is the standard 3x3 grid; two players alternate placing a mark on
   an empty square.
2. Three marks in a row, column or diagonal wins; a full board with no line is a
   draw.
3. The **first placement of a game is bomb-free**. After that, every turn
   *begins* with a bomb roll, before the player places anything.
4. The bomb chance is **fixed at 25% per turn** (a tunable starting value).
5. On a hit, **one of the nine squares is chosen uniformly at random**. If a mark
   is there, it is destroyed; if the square is empty, the bomb **fizzles** and
   both players are told so.
6. The target square glows and a rising fuse plays before the burst.
7. Win/draw is checked **immediately after each placement**, so a completed line
   always wins. A bomb can never cancel a victory, and the last move of every
   game is a real placement.

Turn sequence: *(turn 2 onward)* bomb roll and resolution → placement →
win/draw check → next player.

## Leaderboard

- Records one row per alias: **plays, wins, draws, losses, times blown up,
  bombs survived**. Sorted by wins, with win rate as the tiebreak.
- Data lives in the browser's local storage on that device.
- **Export** produces a versioned JSON file. **Import replaces** the current
  board after a preview and a confirmation; it is a backup/transfer, not a merge.
- Players can **delete a single alias** or **reset the whole board**, each behind
  a confirmation. No rename or merge in v1.
- **Only completed games are recorded.** Quitting mid-game asks for confirmation
  and discards the match.
- Aliases are entered before a match, remembered in two pre-filled slots,
  trimmed and matched case-insensitively, and the two players' names must
  differ.

## Presentation

- **Cartoon style:** chunky drawn marks, a round bomb with a sparking fuse,
  comic "KA-BOOM" bursts, saturated colours, squash-and-stretch placement,
  screen shake, and a win celebration. Loud rather than subtle.
- **Sound:** fuse, boom, fizzle, mark placement, and win fanfare. The mute
  toggle is remembered per device. No ambient music.

## Constraints

- Runs entirely in a browser, responsive for both phone and laptop; no install,
  no accounts, no server, no telemetry.
- All state lives in local storage; files are the only way data moves between
  devices.

## Non-goals for v1

- Networked or online play, accounts, cloud sync.
- An AI opponent; the game is pass-and-play only.
- Undo.
- Bomb variants: blast radius, line-wipe, player-placed bombs, escalating odds.
- Leaderboard merge or rename, and any per-game history view.
- Ambient music.
- Native app packaging or any server component.

## Success signals

- Every rule above works, a full match is playable one-handed on a phone, and
  export → reset → import restores the board exactly.
- Two or three people who have never seen the game play a round unassisted,
  can explain the bomb rule afterwards without being told, and at least one
  starts another game unprompted.

## Open Questions

- **Visual identity** — cannot be settled in conversation. Needs a one-screen
  mockup of the board mid-explosion; that also settles whether marks stay plain
  X and O or become themed characters.
- **Whether 25% *feels* right** — only playtesting can answer; the value is
  tunable.
- **Phone layout** — how the board, both alias badges, the mute toggle and the
  way into the leaderboard share a small screen. A design-time decision.
- **Alias limits** — maximum length, allowed characters, and how many names the
  device remembers. A PRD-time decision.
