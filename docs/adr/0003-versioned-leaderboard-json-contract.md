---
id: ADR-0003
applies_to:
  - "src/leaderboard/io.ts"
  - "src/leaderboard/store.ts"
  - "src/ui/ImportDialog.tsx"
status: Accepted
---

# ADR-0003: Versioned Leaderboard JSON Contract

- **Deciders:** McFuzzySquirrel and project implementation contributors
- **Date:** 2026-12-10

**Technical Story:** Players need to export and restore local leaderboard records without silently accepting incompatible or hostile files.

## Agent Rules

- **MUST:** Serialize and parse leaderboard files with `schemaVersion: 1`.
- **MUST:** Reject unsupported versions, malformed records, duplicate case-folded names, and invalid counters.
- **MUST NOT:** Partially replace current leaderboard state.
- **MUST NOT:** Silently migrate a file from another schema version.

## Verify

- **Check:** Run `npm test -- src/leaderboard/io.test.ts src/ui/ImportDialog.test.tsx`.
- **Expected:** Valid round trips pass and every invalid-file, size, name, duplicate, and counter case leaves the current ledger unchanged.

## Context and Problem Statement

How should leaderboard data move between devices while preserving compatibility and preventing untrusted import data from corrupting local records?

## Decision Drivers

- Portable backup
- Backward and forward compatibility
- Strict data validation
- Atomic replacement

## Considered Options

- Versioned strict JSON
- Unversioned JSON
- CSV or spreadsheet export

## Decision Outcome

Chosen option: "Versioned strict JSON", because it preserves aggregate structure, supports explicit compatibility checks, and rejects unsupported future schemas.

### Positive Consequences

- Clear compatibility boundary
- Readable browser download and import format
- Unknown fields can be ignored without schema migration

### Negative Consequences

- Schema migrations require a new implemented contract
- Future fields cannot silently alter current data

## Pros and Cons of the Options

### Versioned strict JSON

- Good, because it provides a clear schema and validation boundary.
- Bad, because it requires a deliberate migration for incompatible changes.

### Unversioned JSON

- Good, because it is the easiest format to parse.
- Bad, because it cannot safely distinguish incompatible producer versions.

### CSV or spreadsheet

- Good, because it is familiar to some users.
- Bad, because it would lose type and nested-contract clarity and be harder to validate.

## Links

- Related: [ADR-0002](0002-browser-local-ledger-persistence.md)
- Implemented by: [src/leaderboard/io.ts](../../src/leaderboard/io.ts)
