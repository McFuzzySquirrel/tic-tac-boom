---
id: ADR-0002
applies_to:
  - "src/leaderboard/**/*"
  - "src/App.tsx"
status: Accepted
---

# ADR-0002: Browser-Local Ledger Persistence

- **Deciders:** McFuzzySquirrel and project implementation contributors
- **Date:** 2026-12-10

**Technical Story:** Leaderboard records must survive reloads but should not add a server or account system.

## Agent Rules

- **MUST:** Persist aggregate alias records under `tictacboom.ledger.v1` and mute state under `tictacboom.settings.v1`.
- **MUST:** Keep storage failures non-blocking so play can continue.
- **MUST NOT:** Store per-match history in the ledger.
- **MUST NOT:** Let corrupt or unsupported stored data make the app unusable.

## Verify

- **Check:** Run `npm test -- src/leaderboard/store.test.ts src/leaderboard/model.test.ts`.
- **Expected:** Aggregate recording, corrupt-data reset, storage failures, and ranking behavior pass.

## Context and Problem Statement

How should the app retain rivalry totals across reloads while keeping data local and operations failure-tolerant?

## Decision Drivers

- Local persistence
- No backend
- Simple aggregate access
- Graceful storage failures

## Considered Options

- Browser local storage
- IndexedDB
- Server-side database

## Decision Outcome

Chosen option: "Browser local storage", because the ledger is small, aggregate-only, and needs no IndexedDB complexity.

### Positive Consequences

- Native browser persistence
- Small, inspectable JSON payload
- Straightforward export and reset behavior

### Negative Consequences

- Clearing site data or changing storage policy may remove records
- Storage availability differs by browser context

## Pros and Cons of the Options

### Browser local storage

- Good, because it is sufficient for a small aggregate ledger and works in the static app.
- Bad, because it is less suitable for large or complex data and can be cleared.

### IndexedDB

- Good, because it can store larger structured data.
- Bad, because it adds complexity without a corresponding current data requirement.

### Server-side database

- Good, because it could synchronize records.
- Bad, because it conflicts with the static-only and local-privacy constraints.

## Links

- Related: [ADR-0001](0001-static-browser-only-application.md)
- Implemented by: [src/leaderboard/store.ts](../../src/leaderboard/store.ts)
