# tic-tac-boom

A browser-based tic-tac-toe game for two players sharing one device or one player facing the built-in computer opponent. Bombs can remove marks between turns, and an optional Ultimate mode adds nine nested boards.

**Play:** https://mcfuzzysquirrel.github.io/tic-tac-boom/

![Ultimate Tic Tac Boom showcase](docs/showcase/ultimate-mode-tour.gif)

## Table of Contents

- [About](#about)
- [Features](#features)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Configuration](#configuration)
- [Security](#security)
- [How to Contribute](#how-to-contribute)
- [What's Next](#whats-next)
- [License](#license)
- [Acknowledgements](#acknowledgements)
- [Author](#author)

## About

Tic Tac Boom is an offline game with no accounts or remote opponents. Enter one alias to play solo against the computer, or enter two aliases for pass-and-play. Choose Classic or Ultimate. Finished two-player matches update a browser-local leaderboard that can be exported and imported as JSON; solo matches are not recorded.

## Features

| Feature | Description |
|---|---|
| Classic mode | Standard 3x3 tic-tac-toe with a 25% chance of a bomb before turns after the opening placement. |
| Ultimate mode | Nine nested 3x3 boards played one at a time, with macro-board wins or draws. |
| Solo play | Challenge a local tactical computer opponent in either mode, and choose who starts. |
| Bomb theatre | Bomb targets and outcomes are telegraphed before resolution, with synthesized sound and reduced-motion support. |
| Leaderboard | Stores two-player match aggregates, ranks players, supports deletion and reset, and exports/imports a validated JSON file. |
| Browser portability | Settings and leaderboard totals persist in local storage; JSON export moves records between devices. |

## Tech Stack

- React 19.3.1 and React DOM 19.3.1
- TypeScript 7.0.2
- Vite 8.4.2
- Vitest 5.1.2 and jsdom 31.0.1
- Playwright 1.65.2
- GitHub Pages for static deployment

The app has no runtime dependency beyond React and React DOM.

## Architecture

The app is a static single-page React application. `src/App.tsx` owns the in-memory start, match, and leaderboard views. Pure modules under `src/game/` implement board, match, and computer strategy; `src/ui/` renders the screens and controls; `src/leaderboard/` owns ranking, local storage, and JSON import/export.

```mermaid
flowchart LR
    A[Browser] --> B[src/App.tsx]
    B --> C[Classic match UI]
    B --> D[Ultimate match UI]
    B --> E[Leaderboard UI]
    C --> F[src/game/match.ts]
    D --> G[src/game/ultimate-match.ts]
    F --> H[src/leaderboard/store.ts]
    G --> H
    H --> I[Browser localStorage]
    E --> J[Versioned JSON file]
```

Durable implementation decisions are recorded in [Architecture Decision Records](docs/adr/README.md).

## Project Structure

- `src/game/` - board, bomb, match, computer strategy, and Ultimate rules
- `src/ui/` - start, match, Ultimate, leaderboard, controls, and presentation
- `src/leaderboard/` - ranking, local persistence, and JSON file codec
- `src/audio/` - synthesized game cues and mute behavior
- `src/styles/` - theme and motion styles
- `tests/` - Playwright browser journeys
- `docs/features/` - implemented feature specifications
- `docs/adr/` - architecture decision records

## Getting Started

Prerequisites:

- Node.js 22, matching the deployment workflow
- npm

```bash
npm ci
npm run dev
```

Open the URL printed by Vite. Choose **Play solo** and enter one alias to face the computer, or enter two aliases for pass-and-play.

Verify the implementation:

```bash
npm test
npm run typecheck
npm run build
npm run test:e2e
```

See the [User Guide](docs/user-guide.md) for gameplay workflows and the [Administrator Guide](docs/admin-guide.md) for build and deployment operations.

## Configuration

There are no required application environment variables or server settings.

- `tictacboom.ledger.v1` stores leaderboard aggregates and remembered aliases in browser local storage.
- `tictacboom.settings.v1` stores the mute setting.
- `?seed=<integer>` selects a deterministic pseudorandom sequence for testing and development. It is not exposed as an in-game control.
- `?preview=board` opens the development-only board preview in development builds.

## Security

The app collects aliases only and sends no gameplay data to a server. It makes no remote font, image, audio, analytics, or API requests after assets load. Imported leaderboard files are size-limited and validated before a confirmed replacement; invalid files leave stored data unchanged.

## How to Contribute

No standalone `CONTRIBUTING.md` is present. Set up the project with the Getting Started commands, keep changes scoped to the implementation or documentation being updated, and verify relevant unit, typecheck, build, and browser-test gates. A local change should preserve keyboard operation, reduced motion, sound independence, and the 25% bomb rule unless an approved requirement changes it.

## What's Next

No shipped roadmap items are tracked in this documentation set. This project currently has no recorded implementation gaps; future work should be added only after the repository shows implementation evidence.

## License

No license file or SPDX license declaration is present in this repository. No license is granted or claimed by this README.

## Acknowledgements

Built with React, Vite, TypeScript, Vitest, and Playwright. The project uses generated CSS/SVG presentation and synthesized Web Audio cues without remote media assets.

## Author

Maintained in the [McFuzzySquirrel/tic-tac-boom](https://github.com/McFuzzySquirrel/tic-tac-boom) repository. Use GitHub issues for bug reports and feature requests.
