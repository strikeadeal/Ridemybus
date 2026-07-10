# Multiplayer Physical-iPhone Acceptance

Complete this checklist against the private-beta Worker and GitHub Pages
environment before release. Use two physical iPhones on separate networks (for
example Wi-Fi and cellular), with one session in Safari and the other launched
from an installed Home Screen PWA. Record failures here and fix each through a
separate test-first task; do not mark a failed item complete.

## Environment record

- Test date/time and tester:
- Pages URL and commit:
- Worker URL and deployment ID:
- Device A model, iOS version, Safari/PWA mode, and network:
- Device B model, iOS version, Safari/PWA mode, and network:
- Additional devices or players:

## Room and lobby

- [ ] Device A creates a room and sees a six-character code.
- [ ] Native share produces the expected `/Ridemybus/?room=<CODE>` link.
- [ ] Device B opens the link, joins by name, and both rosters update.
- [ ] Duplicate names and a seventh player are rejected safely.
- [ ] Only the host sees permitted start/remove controls; a non-host cannot
      invoke host-only actions through the network inspector.
- [ ] The host cannot start with fewer than two connected players.
- [ ] A new player cannot join after the round starts.

## Complete round and privacy

- [ ] The sequential four-stage deal completes for every player.
- [ ] Each player sees only their own Phase One hand.
- [ ] Phase One HTTP/WebSocket frames were inspected: no response contains the
      undealt deck, reconnect token, socket ticket, or another player's card
      IDs.
- [ ] The host advances to the pyramid and deals the 5–4–3–2–1 layout.
- [ ] Matching cards can be laid down; all clients show the same flips, hands,
      assignments, and revision.
- [ ] The bus rider is selected and all ten bus cards can be resolved.
- [ ] Game over is consistent on both devices and replay creates a fresh round.

## Recovery, updates, and latency

- [ ] Disconnect Device B during an active round; Device A shows the pause
      after the grace period and no game action advances.
- [ ] Reopen the same Device B Safari/PWA profile; it reconnects to the same
      seat and both clients converge on one revision.
- [ ] Close a superseded socket and confirm the replacement connection remains.
- [ ] Trigger an available PWA update during active play; activation waits until
      home, lobby, or game over and then succeeds without losing the seat.
- [ ] Accepted-action propagation is observed below one second under these
      private-beta network conditions. Record representative observations:
- [ ] A deliberately stale command receives a safe current snapshot and the UI
      recovers without duplicating an action.

## Expiry and offline local play

- [ ] With test-controlled time, a room becomes expired at 24 hours and rejects
      create/join/reconnect with the documented safe response.
- [ ] The seven-day expiry tombstone behavior is verified with test-controlled
      time; no private room state is exposed.
- [ ] After loading once, disable all network access and complete a 2-player
      local round through deal, pyramid, bus, game over, and replay.
- [ ] Online mode clearly reports that its server is unavailable while offline.

## Acceptance record

- [ ] Device A model, iOS version, Safari/PWA mode, and network recorded
- [ ] Device B model, iOS version, Safari/PWA mode, and network recorded
- [ ] Create, join, share, sequential deal, pyramid, bus, and replay completed
- [ ] Phase One private-card network frames inspected
- [ ] Disconnect pause and same-device reconnect completed
- [ ] Accepted-action propagation observed below one second
- [ ] Local mode completed after disabling network access

Failures, latency observations, screenshots (with private data redacted), and
follow-up task links:
