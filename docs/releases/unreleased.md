# Tic Tac Boom Unreleased

**Release date:** Unreleased

## Summary

Tic Tac Boom is a static browser game for two people sharing one device. It includes Classic and Ultimate modes, bomb events, a browser-local leaderboard, and JSON leaderboard transfer.

## Highlights

- Classic 3x3 play with bomb hits and fizzles.
- Ultimate nested-board play with mini-boards played to completion and macro-board outcomes.
- Combined leaderboard totals across both modes.
- JSON export and validated import.
- Keyboard, mute, and reduced-motion support.

## Compatibility and Prerequisites

- Current desktop and mobile browsers with JavaScript and local storage.
- Node.js 22 and npm for local development and deployment checks.
- No account, server, database, or external API is required.

## Installation or Upgrade

Play the published GitHub Pages build at https://mcfuzzysquirrel.github.io/tic-tac-boom/.

For local use:

```bash
npm ci
npm run dev
```

No database migration or upgrade procedure is required.

## Known Limitations

- Pass-and-play only; no AI opponent or network multiplayer.
- No per-match history or leaderboard merge/rename.
- No undo.
- Records depend on browser local storage and can be lost if site data is cleared.
- The private package declares version `0.1.0`; no package or GitHub release is currently published.

## Validation

Repository evidence reports:

- Unit and component tests
- TypeScript typecheck
- Vite production build
- Playwright browser journeys

Run the commands in the [README](../../README.md#getting-started) before publishing or relying on a local build.

## Security and Privacy

The app stores aliases and aggregate counters locally. Imported leaderboard JSON is untrusted input: it is checked for size, schema version, allowed names, counters, and arithmetic before it can replace the ledger.

## Documentation

- [User Guide](../user-guide.md)
- [Administrator Guide](../admin-guide.md)
- [Architecture Decision Records](../adr/README.md)
- [Changelog](../../CHANGELOG.md)
