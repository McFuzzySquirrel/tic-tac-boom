# Tic Tac Boom Administrator Guide

## Responsibilities and Architecture

Tic Tac Boom is a static Vite application hosted on GitHub Pages. There is no application server, database, account system, API, or backend secret.

The browser owns:

- The mute setting
- Remembered aliases
- Aggregate leaderboard records
- Explicitly exported leaderboard JSON files

The deployment host only serves the built `dist` directory.

## Prerequisites

- Node.js 22
- npm
- Chromium for local Playwright browser tests
- GitHub Pages enabled by the repository deployment workflow

Install dependencies reproducibly:

```bash
npm ci
```

## Installation

Run locally:

```bash
npm ci
npm run dev
```

Create a production build:

```bash
npm run build
```

The build runs `tsc --noEmit` and writes the static app to `dist`.

## Configuration

The app has no required environment variables.

| Setting | Scope | Storage |
|---|---|---|
| Ledger and alias slots | Browser | `tictacboom.ledger.v1` in local storage |
| Mute | Browser | `tictacboom.settings.v1` in local storage |
| Seed | Test/development URL | `?seed=<integer>` |
| Board preview | Development build only | `?preview=board` |

Do not add server-side environment variables or secrets for normal operation.

## Identity, Secrets, and TLS

- No sign-in, authorization, TLS termination, or secret management is implemented by the app.
- GitHub Pages provides the public hosting URL and HTTPS.
- Aliases are user-entered display names, not identity records.
- Repository administrators should keep deployment credentials and GitHub Actions secrets at the GitHub repository or environment level, never in source or documentation.

## Storage and Backups

Browser local storage is the persistence boundary. Records remain in the exporting browser unless explicitly moved through JSON export/import.

Operational backup:

1. Open the leaderboard.
2. Export the JSON file.
3. Store it outside the browser.

Resetting the ledger removes all aliases and remembered slots but leaves the mute setting intact. Browser site-data deletion removes all app keys.

## Health Checks and Monitoring

Required local checks:

```bash
npm test
npm run typecheck
npm run build
npm run test:e2e
```

The GitHub Actions deployment workflow also runs typecheck, unit tests, and build before uploading `dist` to Pages.

The app does not expose application telemetry or a health endpoint.

## Upgrades and Rollback

Deploy through pushes to `main` or the workflow's manual dispatch:

```text
.github/workflows/deploy-pages.yml
```

For a rollback, restore the intended commit and redeploy it through GitHub Pages. Confirm that browser local storage schema remains compatible. The leaderboard import schema is currently version 1; unsupported versions are rejected.

No database migration or server upgrade is required.

## Troubleshooting

**Build fails:** Run `npm ci` and confirm Node.js 22. Then run `npm run typecheck` and `npm run build` for the first failing phase.

**Playwright cannot start:** Install the Chromium browser through the Playwright setup required by the environment, then rerun `npm run test:e2e`.

**The deployment misses assets:** Confirm Vite produces `/tic-tac-boom/`-based paths and the uploaded artifact is `dist`.

**Browser records disappear:** Inspect whether site data or storage was cleared or blocked. Restore a leaderboard JSON export.

**Imported records are rejected:** Confirm schema version 1, valid alias names, integer counters, and `plays == wins + draws + losses`.

## Security and Privacy Checklist

- [ ] Keep npm dependencies pinned as declared in `package.json` and `package-lock.json`.
- [ ] Keep no secrets or private URLs in source, README text, or leaderboard fixtures.
- [ ] Preserve local-only data handling and no outbound analytics/API behavior.
- [ ] Keep imported file validation before replacement.
- [ ] Review changes for keyboard, mute, and reduced-motion regressions.
- [ ] Confirm production builds do not expose the development-only board preview.

## Recovery and Support

For data recovery, use a previously exported leaderboard file. For application recovery, redeploy the last known commit or restore the repository's current build workflow.

This project has no dedicated support SLA or separate support service. Report reproducible failures and browser versions through GitHub issues.
