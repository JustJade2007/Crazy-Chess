# Changelog

All notable changes to this project will be documented in this file.

## [0.1.4] - 2026-12-24

### Added
- Stockfish varying-difficulty bots for vanilla chess (`Beginner ~400` through `Grandmaster Max`) running in a browser Web Worker (`Bots` tab).
- Separate `bot-engine-check.yml` GitHub Actions workflow and `tests/stockfish.test.ts` unit tests.

## [0.1.3] - 2026-12-24

### Added
- Local website integration test suite (`tests/localServer.test.ts`) testing live HTTP endpoints and end-to-end WebSocket multiplayer games with in-memory storage.
- Windows local test runner (`test-local.bat`), `npm run test:local` script, and `ci-test.yml` GitHub Actions workflow.

## [0.1.2] - 2026-12-24

### Added
- Email/password sign-up and sign-in via Firebase Auth with automatic verification email sending and password reset.
- Server-side and client-side email verification gate for Ranked matchmaking.

## [0.1.1] - 2026-12-24

### Changed
- Redesigned the web UI with a classic Chess.com-inspired visual system: warm charcoal surfaces, 3D beveled green action buttons, a left vertical navigation sidebar, crisp white/dark/red digital clocks, striped move history, and tournament board styling.

## [0.1.0] - 2026-12-24

### Added
- Initial release of Crazy Chess multiplayer chess web application.
- Extensible shared ruleset engine (`shared/engine/`) with `standard-chess` ruleset powered by `chess.js`.
- Express + WebSocket (`ws`) server with authoritative server clocks, 60-second reconnect grace timer, room manager, and in-game text chat.
- Private room codes, shareable invite links, and public lobby list with customizable time controls, color selection, and takebacks.
- Ranked auto-matchmaking queue for Blitz, Rapid, and Classical with Elo ratings (starting at 1200) and Cloud Firestore persistence.
- Firebase Auth (Google Sign-In) integration for Ranked mode and guest play for Quick/Private matches.
- Release and Beta Cloud Run deployment support with an in-app Beta Build / Release channel switcher (`chess.justjade.cc` and `beta.chess.justjade.cc`).
- GitHub Actions workflow (`sync-release-to-beta.yml`) to automatically merge pushes from `release` into `beta` and deploy the beta service.
- Live server status endpoint (`/api/status-badge`) and README status badges for `online`, `maintenance`, `updating`, and `offline` states.
- Automated unit test suite (`vitest`) and Windows local launcher (`launch-local.bat`).
