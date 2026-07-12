# Ride the Bus

Ride the Bus is an installable iPhone PWA for a 2–6 player card game. Friends
can play live from separate phones, or use the original pass-the-phone local
mode. Online play is deliberately synchronous and has no voice or text chat,
so players should stay together on a separate call.

## Play online

1. Choose **Play online**, enter your name, and create a room.
2. Share the invite link or six-character room code. Each friend joins from
   their own phone; the host starts when 2–6 players are connected.
3. The host controls round transitions. Phase One moves between players in
   order and each hand stays private to its owner. The pyramid and bus are an
   open table shared by everyone.

If a phone loses its connection, the room pauses. Reopen the same Safari tab or
installed PWA on that device to reconnect; the reconnect credential is stored
only on that device. A player cannot join after the round starts. Rooms expire
24 hours after creation.

Online play requires a network connection. For the social part of the game,
use FaceTime, a phone call, or another call alongside the app.

## Play locally

Choose **Play locally**, add 2–6 names, and pass one phone between players.
Local mode remains available offline after the PWA has been loaded once. Online
rooms do not work offline.

## Install on iPhone

Modern iPhone Safari and installed-PWA launch are supported. Open the deployed
site in Safari, tap **Share**, choose **Add to Home Screen**, then launch from
the new icon. The app respects safe areas around the notch, Dynamic Island, and
home indicator.

## How a round works

- **Deal your hand:** each player calls red/black, higher/lower,
  inside/outside, and suit. Every dealt card remains in that player's hand.
- **Build the pyramid:** cards are flipped from the five-card base to the apex.
  Players lay matching ranks and assign the row's drinks.
- **Ride the bus:** the player holding the most cards rides (ties go to the
  highest total rank, then seat order). The rider answers the four calls —
  red/black, higher/lower, inside/outside, suit — in a row from a freshly
  reshuffled 52-card deck. A wrong answer costs one drink and restarts from
  question 1 with new cards; four straight correct answers end the ride.

The deck has 52 cards and no jokers. Ace is high. Equal ranks lose a
higher/lower call, and inside is strictly between the two boundary cards.

## Local development

Requires Node.js 20 or newer.

```bash
npm ci
npm run dev -w @ridemybus/room-worker
```

In a second terminal:

```bash
npm run dev -w @ridemybus/web
```

The web app defaults to `http://127.0.0.1:8787` for local room traffic. Run the
complete automated checks with:

```bash
npm run typecheck
npm test
VITE_ROOM_API_URL=https://rooms.example.invalid \
  VITE_ROOM_CONNECT_ORIGINS="https://rooms.example.invalid wss://rooms.example.invalid" \
  npm run build
npx playwright install webkit
npm run test:e2e -w @ridemybus/web
```

The static PWA is emitted to `apps/web/dist`; the Worker dry-run bundle is
emitted to `apps/room-worker/dist`. See
[`docs/multiplayer-operations.md`](docs/multiplayer-operations.md) for Cloudflare
and GitHub Pages setup, rollout, rollback, and troubleshooting. Private-beta
release acceptance is in
[`docs/multiplayer-acceptance.md`](docs/multiplayer-acceptance.md).

## Architecture

The npm workspaces contain:

- `apps/web`: React, TypeScript, Vite, and Workbox PWA.
- `apps/room-worker`: Cloudflare Worker and one SQLite-backed Durable Object per
  room.
- `packages/game-core`: deterministic game rules shared by local and online
  modes.
- `packages/protocol`: strict versioned client/server message schemas.

The Worker is authoritative for online games. It stores the deck and projects a
seat-specific view, so another player's private Phase One card IDs are never
sent to a client.
