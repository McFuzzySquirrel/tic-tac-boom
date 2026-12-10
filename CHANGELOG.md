# Changelog

All notable project changes are documented here. This file follows Keep a Changelog categories.

## [Unreleased]

### Added

- Classic Tic Tac Boom matches with alternating placements and 25% bomb rolls.
- Ultimate Tic Tac Boom mode with nested-board routing, closure, and macro-board outcomes.
- Synthesized audio cues, mute control, visible bomb theatre, and reduced-motion behavior.
- Browser-local leaderboard aggregates for plays, wins, draws, losses, marks blown up, and bombs survived.
- Versioned leaderboard JSON export/import with preview and confirmation.
- Keyboard-completable, phone-responsive start, match, result, and leaderboard interfaces.
- Unit and browser test coverage for game rules, leaderboard handling, presentation, and both match modes.
- Static GitHub Pages deployment through GitHub Actions.

### Changed

- None recorded beyond the initial implementation milestones.

### Deprecated

- None.

### Removed

- None.

### Fixed

- None recorded.

### Security

- Leaderboard imports are limited and validated before an atomic replacement.
