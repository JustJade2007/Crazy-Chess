# Crazy Chess

A multiplayer chess web application built with TypeScript, React, Vite, Express, WebSockets, and an extensible ruleset engine designed to support future custom chess variants, abilities, and multi-player modes.

## Server Status

[![Release Server Status](https://img.shields.io/endpoint?url=https%3A%2F%2Fchess.justjade.cc%2Fapi%2Fstatus-badge)](https://chess.justjade.cc)
[![Beta Server Status](https://img.shields.io/endpoint?url=https%3A%2F%2Fbeta.chess.justjade.cc%2Fapi%2Fstatus-badge)](https://beta.chess.justjade.cc)

| State | Meaning |
| :--- | :--- |
| **online** | Server is live and accepting matches |
| **maintenance** | Scheduled maintenance in progress |
| **updating** | New build is rolling out |
| **offline** | Server is offline or unreachable |

To update the reported status on Cloud Run:
```bash
gcloud run services update crazy-chess --region=us-central1 --project=crazy-chess-web --update-env-vars="SERVER_STATUS=maintenance"
```

## Features (v0.1.0)

- **Customizable Multiplayer Rooms**:
  - Private rooms via 6-character room code or shareable invite link (`/room/CODE`).
  - Public lobby browser for open custom games.
  - Configurable time controls (Blitz, Rapid, Classical presets, custom minutes + increment, or untimed), color selection (White / Black / Random), optional takebacks, draw offers, resign, and rematch.
- **Ranked Mode**:
  - Requires signing in with Google or a verified email/password account (Firebase Auth).
  - Auto-matchmaking queue with separate **Blitz**, **Rapid**, and **Classical** Elo ratings (starting at 1200) and a live leaderboard backed by Cloud Firestore.
- **Stockfish Bots**:
  - Play offline-ready vanilla chess against Stockfish at 6 difficulty levels (`Beginner ~400` to `Grandmaster Max`) in the **Bots** tab.
- **Board & Match UX**:
  - Dark slate UI with a high-contrast tournament board, drag-and-drop and click-to-move, legal move hints, SAN move history, captured pieces, and full in-game text chat with a mute toggle.
  - 60-second reconnect grace window via session token.
- **Release & Beta Build Channels**:
  - Deploys both `release` and `beta` Cloud Run services with an in-app **Beta Build** / **Release** channel switcher in the navigation bar.
- **Extensible Ruleset Engine (`shared/engine/`)**:
  - Pluggable `RulesetDefinition` interface supporting arbitrary board topologies, custom pieces, multi-seat turn order, action pipelines, and custom win/draw evaluators.

## Local Development

1. Copy `.env.example` to `.env` and adjust values as needed (set `USE_MEMORY_STORE=true` if running locally without Google Cloud Firestore credentials).
2. Install dependencies and start the dev server:
   ```bash
   npm install
   npm run dev
   ```
   - Frontend: `http://localhost:5173`
   - Backend + WebSocket server: `http://localhost:8080`
3. Or run the production build locally on Windows using `launch-local.bat`.

## Testing & Verification

```bash
npm run typecheck
npm test
npm run test:local
npm run build
```

On Windows, you can also run `test-local.bat` to execute typechecking, unit tests, local HTTP+WebSocket integration tests, and the production build in one step.

## Google Cloud Deployment

Deployed to Google Cloud Run in `us-central1` (`max-instances=1`, scale-to-zero) with Cloud Firestore (Native mode):
- `crazy-chess` (`BUILD_CHANNEL=release`) — `https://chess.justjade.cc`
- `crazy-chess-beta` (`BUILD_CHANNEL=beta`) — `https://beta.chess.justjade.cc`

GitHub Actions workflows in `.github/workflows/`:
- `sync-release-to-beta.yml`: Automatically merges pushes from `release` into `beta` and triggers the `beta` Cloud Run deployment.
- `deploy-cloud-run.yml`: Deploys `release` or `beta` to Cloud Run when Workload Identity Federation variables (`GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_SERVICE_ACCOUNT`) are configured.

### Enabling Google Sign-In for Ranked Mode

1. Open the [Firebase Console](https://console.firebase.google.com/) and add/select the `crazy-chess-web` project.
2. Enable **Authentication → Sign-in method → Google**, and add `chess.justjade.cc`, `beta.chess.justjade.cc`, and your `*.run.app` domains under **Authorized domains**.
3. Register a Web App in Firebase Project Settings and set `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_PROJECT_ID`, and `FIREBASE_APP_ID` as environment variables on both Cloud Run services.
