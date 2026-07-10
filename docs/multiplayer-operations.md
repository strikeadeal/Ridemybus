# Multiplayer Operations

This runbook covers the private-beta Cloudflare room service and GitHub Pages
client. The Worker must be deployed before the matching client because the
client can require a newer protocol immediately after publication.

## Local development

Install Node.js 20 or newer, then run `npm ci`. Start these commands in separate
terminals from the repository root:

```bash
npm run dev -w @ridemybus/room-worker
npm run dev -w @ridemybus/web
```

The Worker listens on `http://127.0.0.1:8787` and Vite on
`http://localhost:5173/Ridemybus/`. If overriding either address, set all three
values consistently: the Worker's `ALLOWED_ORIGINS`, `VITE_ROOM_API_URL`, and
the HTTP/WebSocket origins in `VITE_ROOM_CONNECT_ORIGINS`.

Run the release checks with:

```bash
npm run typecheck
npm test
VITE_ROOM_API_URL=https://rooms.example.invalid \
  VITE_ROOM_CONNECT_ORIGINS="https://rooms.example.invalid wss://rooms.example.invalid" \
  npm run build
npx playwright install webkit
npm run test:e2e -w @ridemybus/web
```

`npm run build -w @ridemybus/room-worker` performs a local Wrangler dry run.

## One-time production setup

1. Run `npx wrangler login`, then `npx wrangler whoami` to verify the account.
2. Confirm `apps/room-worker/wrangler.jsonc` permits only local development and
   the exact Pages origin: `https://strikeadeal.github.io`.
3. Add GitHub Actions secrets `CLOUDFLARE_API_TOKEN` and
   `CLOUDFLARE_ACCOUNT_ID`. The token needs only permission to deploy this
   Worker; never expose either value through a `VITE_` variable.
4. Deploy once with `npm run deploy -w @ridemybus/room-worker` and record the
   HTTPS URL printed by Wrangler, for example
   `https://ride-the-bus-rooms.<account-subdomain>.workers.dev`.
5. Add GitHub repository variables:
   - `VITE_ROOM_API_URL`: that exact HTTPS Worker URL, without a trailing slash.
   - `VITE_ROOM_CONNECT_ORIGINS`: the exact HTTPS and WSS origins separated by a
     space, for example `https://…workers.dev wss://…workers.dev`.

These repository variables are public client configuration. Cloudflare
credentials belong only in GitHub encrypted secrets. The production PWA's CSP
is generated from `VITE_ROOM_CONNECT_ORIGINS`; do not use wildcards.

## Production deployment

The GitHub Pages workflow runs on its configured release branch or manually.
It installs from the lockfile, validates the two public endpoint variables,
runs the complete automated gate, deploys the Worker, builds the client,
uploads `apps/web/dist`, and then publishes Pages. To perform the equivalent
Worker release locally:

```bash
npm ci
npx wrangler login
npx wrangler whoami
npm run deploy -w @ridemybus/room-worker
```

Then build the exact client bundle and publish `apps/web/dist`:

```bash
VITE_ROOM_API_URL=https://ride-the-bus-rooms.<account-subdomain>.workers.dev \
  VITE_ROOM_CONNECT_ORIGINS="https://ride-the-bus-rooms.<account-subdomain>.workers.dev wss://ride-the-bus-rooms.<account-subdomain>.workers.dev" \
  npm run build -w @ridemybus/web
```

## Protocol rollout and rollback

Deploy backward-compatible Worker changes before the web client. For a
protocol-version change, keep the Worker able to reject an old client with
`CLIENT_UPDATE_REQUIRED`, deploy and verify the Worker, then publish the web
bundle. Exercise a complete private round before widening access.

If the room service misbehaves, stop the Pages release and roll the Worker back
to the last known-good Cloudflare deployment:

```bash
npx wrangler deployments list -c apps/room-worker/wrangler.jsonc
npx wrangler rollback -c apps/room-worker/wrangler.jsonc <version-id>
```

Also restore the matching previous Pages artifact or commit. Never roll back
only one side across an incompatible protocol boundary. A rollback does not
undo stored room data; schema changes therefore need a forward-compatible
migration plan.

## Logs and troubleshooting

Inspect live Worker logs with:

```bash
npx wrangler tail -c apps/room-worker/wrangler.jsonc
```

Use room code, public error code, protocol version, revision, timestamp, and a
redacted command ID to correlate a problem. Check, in order: `/health`, the
browser's exact Origin, the HTTPS API variable, the WSS CSP origin, protocol
version, and whether the room is paused, expired, or locked. A reconnect must
come from the same browser profile that created or joined the seat; private
browsing, clearing site data, or changing devices removes that credential.

Never log raw commands, reconnect tokens, socket tickets, credentials,
authoritative decks, Durable Object storage snapshots, browser local storage,
or private Phase One card IDs. Do not ask players to paste those values into an
issue. Logs and screenshots used for support must redact room codes and names
when they are no longer needed.

## Service limits and retention

Private beta supports 2–6 players per room and fewer than roughly 20 concurrent
rooms. Joining locks when a round starts. A disconnected room pauses rather
than replacing its host, and there is no host migration. Rooms expire after 24
hours; an expiry tombstone is retained for seven days so stale links return an
explicit expiry response. Online play requires connectivity; local mode is the
offline fallback.
