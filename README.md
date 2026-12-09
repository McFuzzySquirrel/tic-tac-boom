# tic-tac-boom

A cartoon pass-and-play tic-tac-toe where a random bomb can blow a mark off the board between turns, with a local leaderboard you can export and import as JSON.

**Play:** https://mcfuzzysquirrel.github.io/tic-tac-boom/

## Run locally

```bash
npm install
npm run dev
```

Open the printed URL, type two player names, and play.

## Verify

```bash
npm test
npm run typecheck
npm run build
npm run test:e2e
```

## How it works

- Three-in-a-row wins; a draw is a full board.
- The first move is bomb-free. After that, every turn starts with a 25% bomb roll that picks one of the nine squares; a mark there is removed, an empty square fizzles.
- Wins are checked immediately after each placement, so a bomb can never cancel a victory.
- The leaderboard keeps plays, wins, draws, losses, times blown up and bombs survived per alias, and moves between devices as a versioned JSON file.

## Deployment

Pushes to `main` run `.github/workflows/deploy-pages.yml`, which tests, builds with the `/tic-tac-boom/` base path, and publishes `dist` to GitHub Pages.
