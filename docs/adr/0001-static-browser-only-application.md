---
id: ADR-0001
applies_to:
  - "src/**/*"
  - "index.html"
  - "vite.config.ts"
  - ".github/workflows/deploy-pages.yml"
status: Accepted
---

# ADR-0001: Static Browser-Only Application

- **Deciders:** McFuzzySquirrel and project implementation contributors
- **Date:** 2026-12-10

**Technical Story:** The app is specified as a two-player local static web experience with no accounts or network API.

## Agent Rules

- **MUST:** Keep gameplay state, alias entry, and leaderboard data in browser code or browser storage.
- **MUST NOT:** Introduce a backend, remote API, account system, or runtime server dependency for core gameplay.
- **SHOULD:** Keep presentation assets and audio bundled or synthesized locally.

## Verify

- **Check:** Run `npm run build` and inspect `dist` and source imports for remote runtime URLs.
- **Expected:** A static Vite build succeeds and core gameplay performs no outbound API requests.

## Context and Problem Statement

The product needs instant local play and no setup beyond opening a browser. Which deployment architecture best matches that boundary?

## Decision Drivers

- No backend or account requirement
- Low hosting cost and simple deployment
- Pass-and-play privacy
- Zero runtime network dependency

## Considered Options

- Static SPA with browser storage
- Traditional hosted application with a backend
- Hybrid static frontend with remote leaderboard service

## Decision Outcome

Chosen option: "Static SPA with browser storage", because it satisfies the no-account, no-network, and two-person shared-device constraints.

### Positive Consequences

- Simple GitHub Pages deployment
- No server availability or database operation requirement
- Gameplay and records remain on the device

### Negative Consequences

- Records do not sync between browsers automatically
- Users own backups through JSON export

## Pros and Cons of the Options

### Static SPA with browser storage

- Good, because it needs no server or external service.
- Bad, because browser storage and cross-device transfer are user-managed.

### Traditional hosted application

- Good, because it could provide accounts and synchronization.
- Bad, because it conflicts with the no-backend constraint and adds privacy and operations cost.

### Hybrid static frontend

- Good, because it could centralize rankings.
- Bad, because it adds network dependencies and storage-security responsibilities outside the product scope.

## Links

- Related: [PRD](../PRD.md)
- Implemented by: [src/App.tsx](../../src/App.tsx)
