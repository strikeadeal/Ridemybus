# Remote Multiplayer Design

**Status:** Approved design

**Date:** 2026-07-10
**Target:** Private beta on modern iPhone Safari and installed iPhone PWAs

## Objective

Add live remote multiplayer to Ride the Bus so two to six people can play from separate iPhones without passing one device. Preserve the current sequential game rhythm, house rules, visual identity, and offline local mode. Both online and local rounds enforce the same two-to-six-player limit so one 52-card deck always covers all three phases.

The multiplayer system must keep every phone synchronized, prevent clients from seeing or changing secret state, survive ordinary network interruptions, and remain small enough to operate as a private beta without a conventional server.

## Existing System

The current application is a client-only React/Vite PWA. One `useReducer` instance owns the roster, shuffled deck, every player's hand, phase transitions, and all controls. The game rules are mostly pure and well tested, but identity creation and deck shuffling currently occur inside the reducer. There is no persistence, transport, backend, or distinction between public and player-private state.

The deployed PWA is a static GitHub Pages bundle under `/Ridemybus/`. Its service worker precaches the full interface for offline use.

## Product Decisions

| Area | Decision |
| --- | --- |
| Play style | Live, synchronous rooms |
| Phase One | Sequential turns |
| Shared-table control | Designated host/dealer |
| Identity | Anonymous display names; no accounts |
| Joining | Shareable link or short room code |
| Players | Two to six |
| Disconnects | Pause the round and preserve the seat for reconnection |
| Communication | Players use a separate voice/video call |
| Existing mode | Keep pass-the-phone as offline **Play locally** |
| Supported devices | Modern iPhone Safari and installed iPhone PWAs |
| Initial scale | Private beta, fewer than roughly 20 simultaneous rooms |
| Pyramid pacing | Host decides when to advance |
| Late joining | Roster locks when a round begins |
| Backend | Cloudflare Worker plus one Durable Object per room |

## Scope

### Included

- Online home, create-room, join-room, and lobby flows.
- Anonymous seats with same-device reconnection.
- A server-authoritative game engine and player-specific state views.
- Live WebSocket synchronization for every phase.
- Presence, pausing, reconnection, and room expiry.
- Host permissions and player action permissions.
- Existing offline local play using the same game rules.
- Automated privacy, integration, end-to-end, and deployment checks.
- Basic operational metrics and abuse controls.

### Excluded

- User accounts, cross-device identity recovery, profiles, or game history.
- Android, desktop, and tablet support commitments for the first release.
- Built-in chat, reactions, audio, video, or push notifications.
- Spectators and players joining an active round.
- Host migration after the host loses access to their seat.
- Matchmaking, public room discovery, leaderboards, and drink tracking.
- Converting an active online room into a local game.

## Architecture

The repository becomes an npm-workspaces TypeScript monorepo with four boundaries:

```text
apps/
  web/            React/Vite PWA and local/online controllers
  room-worker/    Cloudflare routing Worker and Room Durable Object
packages/
  game-core/      Pure deterministic rules and authoritative transitions
  protocol/       Runtime message schemas and shared TypeScript contracts
```

### Game core

`game-core` owns cards, phases, rules, full authoritative state, commands, and deterministic state transitions. It has no dependency on React, browser storage, networking, or Cloudflare.

Random deck order, player identifiers, and time-dependent values are supplied at the boundary rather than created inside transitions. Production uses cryptographically secure values; tests inject fixed values. Local and online play therefore execute the same rules without sharing transport or persistence code.

### Protocol

`protocol` defines runtime-validated discriminated messages for HTTP requests, WebSocket commands, snapshots, acknowledgements, presence, and stable errors. The runtime schemas are the source of truth for corresponding TypeScript types. Every message carries a protocol version.

### Web PWA

The PWA retains the existing visual components and gains a mode-level shell. Local mode owns a `game-core` state instance and remains offline. Online mode owns only a personalized `RoomView`; it sends commands and never constructs or mutates authoritative game state.

### Room service

The routing Worker creates rooms, locates each room by code, validates HTTP envelopes and origins, and forwards work to the correct Durable Object. One Durable Object is the serialized authority for one room. It owns room membership, credentials, presence, the complete game state, persistence, and attached WebSockets.

The existing GitHub Pages deployment continues serving the PWA. The PWA connects to the Cloudflare HTTPS and WSS endpoint. Production and local-development origins are explicitly allowed.

## Room Identity and Authentication

A room code is six uppercase characters drawn from a human-friendly alphabet that excludes visually ambiguous characters. A code locates a room but is not a reusable seat credential. Room creation initializes the named Durable Object only if unused and generates another code on collision.

Creating or joining a room issues:

- A stable player/seat identifier.
- A 256-bit opaque reconnect token returned once to that device.
- The initial personalized room snapshot.

The PWA stores the reconnect token locally on the device. The Durable Object stores only its SHA-256 hash. Reusable reconnect tokens are sent only in an HTTPS authorization header and are never placed in URLs or logs.

Before opening a WebSocket, the PWA exchanges the reconnect token for a random, single-use connection ticket that expires after 30 seconds. Only that short-lived ticket appears in the WebSocket URL. Consuming the ticket invalidates it.

Opening a second connection with the same seat token replaces and closes the older connection. No account-backed recovery exists if the player deletes browser storage or moves to another device.

## Authoritative Room State

Each room persists:

- Room code, status, protocol version, created/updated timestamps, and revision.
- Host seat identifier.
- Two to six seats with display names and connection state.
- Hashed reconnect credentials and unconsumed socket tickets.
- Complete authoritative game state, including the shuffled deck.
- Recently processed command identifiers and their outcomes for idempotency.
- Disconnect and expiry deadlines.

Room snapshots are persisted after every accepted domain command and every membership change that must survive eviction. A Durable Object alarm services the nearest disconnect or expiry deadline. Important state is never assumed to survive only in memory.

## Player-Specific Views and Privacy

The room never broadcasts its authoritative state directly. A pure projection function receives the full state and a viewer seat, then returns a `RoomView` containing only authorized information and explicit permitted actions.

Projection rules are:

- The undealt deck, credential hashes, tickets, and internal bookkeeping are never exposed.
- In the lobby, all players see names, host status, and connection status.
- During Phase One, a player sees their own revealed cards and completed hand. Other players see the active player's name, stage, progress, and give/drink outcome, but not card identity or rank.
- Completed Phase One hands remain private until the pyramid begins.
- During Phase Two, every remaining hand is public under the existing open-table rule.
- Pyramid cards, lay-downs, targets, bus cards, and game-over results are public once revealed.

Privacy tests generate views for every seat in every phase and assert that forbidden fields and card identities are absent from serialized payloads.

## Commands and Synchronization

Every client command includes:

- A unique `clientCommandId`.
- The latest room revision observed by the sender.
- A discriminated action type and validated payload.
- Phase-specific preconditions such as the current stage or pyramid card.

The Durable Object checks authentication, connection state, role, turn ownership, phase, payload references, and domain rules. The server is the security boundary; client-side disabled controls are only a usability feature.

Commands are processed in Durable Object order. A global revision mismatch does not automatically reject an otherwise independent pyramid lay-down: the referenced pyramid card must still be current, face up, and match a card still held by the sender. Commands whose relevant preconditions changed are stale and are rejected. This allows two eligible players to act close together while ensuring that a host's accepted advance closes the previous card immediately.

An accepted command:

1. Produces a new authoritative state through `game-core`.
2. Persists the state and increments the room revision atomically.
3. Records the command outcome for duplicate detection.
4. Sends an acknowledgement to the actor.
5. Broadcasts a fresh personalized snapshot to every connection.

The state is small, so the initial release sends full snapshots instead of incremental patches. Repeating a processed command ID returns its recorded outcome without applying it again. A rejected command sends a stable error code, a friendly message, and the latest personalized snapshot.

## Permission Model

### Lobby

- Players may rename their own seat before a round starts; names are trimmed, limited to 32 characters, and unique case-insensitively within a room.
- The host may remove guests and start when two to six players are connected.
- Starting locks the roster.

### Phase One

- Only the active player may guess or advance their result.
- Everyone else has a read-only spectator view.
- Turns remain sequential in roster order.

### Pyramid

- Only the host may flip or advance the current pyramid card.
- Any connected player may lay one of their own eligible matching cards and select another player as the drink target.
- A player cannot target themselves.
- The host may advance at any time; actions processed afterward are rejected as stale.

### Bus

- Only the host may flip or advance bus cards.
- All players see the same public result.

### Round completion and abandonment

- Only the host may start another round with the same locked roster.
- Only the host may return everyone to an editable lobby.
- During an active round, a guest may close or leave the room, but their seat remains and the room pauses.
- The host may end the active round after confirmation, clearing game state and returning everyone to the lobby.

## Product Flow

### Home and joining

The home screen makes **Play online** primary and retains **Play locally**. Online play offers create-room and join-with-code actions. Opening a shared link supplies the room code through the existing GitHub Pages URL query string and takes the user to join or reconnect without requiring server-side SPA routing.

The lobby shows the room code, a native share action with copy fallback, connected players, a host badge, and host-only controls. A round cannot start until all two to six seats are connected.

### Phase One

The active player uses the current card-table experience on their phone. Spectators see stage progress, outcomes, and face-down placeholders. When the fourth result is accepted, the server saves that player's hand and advances to the next seat. The last completed hand transitions the room to the pyramid.

### Pyramid

The transition explicitly announces that the table is now open and all hands are visible. The host controls flipping and advancement. Eligible players use their own hand to choose a matching card and then another player as target. The shared announcement identifies the source, target, and drinks assigned.

### Bus and game over

The host controls all ten bus-card reveals and advances. Every player sees the selected rider and public results. At game over, host-only actions start another round or return the room to its editable lobby.

## Client Structure

The web application uses separate controllers with a common presentation-facing shape:

- `LocalGameController` owns a local `game-core` state and synchronous commands.
- `OnlineRoomController` owns the latest `RoomView`, ticket/reconnect workflow, and asynchronous commands.
- Presentational phase screens receive a view, permitted actions, and callbacks. They do not know whether authority is local or remote.

New interface areas are limited to the mode home, online setup, lobby, spectator states, connection indicator, and full-screen paused/reconnecting/expired/incompatible states. Existing Card, Hand, Pyramid, StageTrack, Choice, safe-area, animation, and reduced-motion behavior remain reusable.

The server includes permitted actions in each personalized snapshot. The client uses these to show or disable controls, but the server still validates every command.

## Connection and Pause Behavior

When a required WebSocket closes, the room becomes non-actionable immediately. A five-second presentation grace period avoids flashing a full-screen pause during a quick network transition; compact connection status appears during the grace period. If the player has not returned after five seconds, all clients see who is offline.

The disconnected PWA becomes read-only over its last valid snapshot, requests a new connection ticket, and retries with capped exponential backoff. Browser online and visibility events trigger immediate retries. Reconnection begins with a complete current snapshot and clears the pause automatically once every seat is connected.

If Cloudflare is unreachable, the online game remains read-only. It does not continue optimistically and cannot be converted to local state, because either behavior could create competing decks.

If the host disconnects, host authority is not transferred. The room waits for the host or for its expiry. If a guest intentionally leaves, the same pause behavior applies until they reconnect or the host ends the round and edits the roster in the lobby.

## Room Expiry and PWA Updates

Rooms expire 24 hours after their last membership or gameplay activity, even if abandoned guest sockets remain connected. The Durable Object alarm deletes game state, membership, and credentials, then retains only a non-sensitive expiry tombstone for seven days. Returning devices receive a stable `ROOM_EXPIRED` response rendered as a dedicated screen. After seven days, the tombstone is also deleted and the code behaves as an unknown room.

The PWA may download updated assets in the background, but it activates a waiting version only from the home, lobby, or game-over state. An active round is never intentionally reloaded for an update. If iOS terminates the PWA, reconnection remains sufficient to restore it.

A protocol-version handshake occurs before joining a socket. An unsupported cached client receives `CLIENT_UPDATE_REQUIRED` and an update action rather than entering a room with incompatible messages.

## Error Model

Protocol errors use stable codes and user-facing text. At minimum:

- `INVALID_MESSAGE`
- `ROOM_NOT_FOUND`
- `ROOM_EXPIRED`
- `ROOM_FULL`
- `ROOM_LOCKED`
- `NAME_TAKEN`
- `INVALID_CREDENTIAL`
- `TICKET_EXPIRED`
- `CLIENT_UPDATE_REQUIRED`
- `ROOM_PAUSED`
- `ACTION_FORBIDDEN`
- `ACTION_STALE`
- `ACTION_INVALID`
- `SERVER_UNAVAILABLE`

Expected domain errors do not disconnect the socket. Malformed, oversized, or repeatedly abusive traffic may be closed. Unknown server failures return a generic response, preserve authoritative state, and are recorded without secret payloads.

## Security and Abuse Controls

- All production traffic uses HTTPS/WSS.
- HTTP and WebSocket origins are allowlisted for GitHub Pages production and explicit development origins.
- Incoming payloads are runtime validated and size limited.
- Room creation, joining, and socket-ticket issuance are throttled by source and room.
- Room codes are difficult to enumerate at private-beta scale, while reconnect tokens provide actual seat authority.
- Reusable credentials, socket tickets, undealt cards, and private hands are excluded from logs.
- Display names are rendered as text, never injected as HTML.
- A restrictive Content Security Policy limits script and connection origins.
- Token compromise permits control of only one anonymous, short-lived seat; no personal account or payment data exists.

## Testing Strategy

### Game core

- Preserve all current deck, rule, reducer, and tie-break tests.
- Add deterministic two-to-six-player full-round fixtures.
- Verify injected randomness and identifiers rather than environment globals.
- Confirm the 52-card constraint for the maximum six-player roster.

### Protocol, authorization, and privacy

- Parse valid and invalid HTTP/WebSocket messages through runtime schemas.
- Test every action against roles, phases, turn ownership, pause state, and targets.
- Serialize every player's view at every phase and scan for forbidden cards, deck fields, hashes, and tickets.
- Verify duplicate commands are idempotent and semantically stale commands cannot mutate state.

### Durable Object integration

- Create, join, lock, replay, and expire rooms.
- Attach two to six simulated WebSockets and complete a full round.
- Exercise near-simultaneous pyramid lay-downs and host advancement.
- Disconnect every role, enforce pause, replace an older socket, and reconnect from persisted state.
- Evict/reconstruct the Durable Object and verify storage is authoritative.
- Test the 24-hour cleanup alarm and protocol-version rejection.

### Web and end-to-end

- Test local and online controllers independently from presentational components.
- Run multi-context browser tests for create, share-code join, sequential Phase One, pyramid actions, bus, replay, and lobby return.
- Verify spectator privacy from serialized network responses, not only from hidden DOM elements.
- Exercise service-worker update deferral and cached-client incompatibility.
- Perform final acceptance with at least two physical iPhones on separate networks, including an installed PWA.

## Deployment and Operations

GitHub Actions runs formatting checks, type checking, unit tests, Durable Object integration tests, browser tests, and production builds. The current Pages workflow continues deploying `apps/web`. A separate authenticated job publishes `apps/room-worker` after its tests pass.

The Worker is deployed before a web client that depends on it. Protocol changes remain backward compatible during rollout or increment the minimum supported protocol version so stale clients fail explicitly.

Operational telemetry records active rooms, current connections, accepted and rejected commands by code, reconnection frequency, action latency, alarm failures, and unhandled errors. It never records raw command payloads containing card or credential state. The private beta does not add a third-party analytics or user-tracking service.

## Success Criteria

The first multiplayer release is complete when:

1. Two to six iPhones can create, join, and complete repeated rounds without divergent state.
2. Only permitted seats can affect each action, and the server rejects forged client commands.
3. Undealt cards and private Phase One hands never appear in unauthorized serialized views.
4. Room state survives Durable Object hibernation, eviction, and individual network interruptions.
5. Reconnection restores the correct screen and permissions without manual state recovery.
6. Typical accepted actions appear on every connected phone within one second during private-beta testing.
7. A disconnected player pauses the round and reconnecting resumes it without losing a seat.
8. Local pass-the-phone mode still builds, passes its rule tests, and works without a network after installation.
9. Inactive game, membership, and credential data are removed after 24 hours; only the seven-day expiry tombstone remains.
10. CI and physical-iPhone acceptance tests pass before production rollout.

## Risks and Mitigations

- **iOS suspends background PWAs:** treat the server as authoritative, show presence clearly, and make reconnection a first-class path.
- **A cached client speaks an old protocol:** negotiate versions before WebSocket admission and defer service-worker activation to safe screens.
- **Anonymous identity is lost with browser storage:** state the same-device limitation clearly; account recovery is intentionally outside the private beta.
- **Host disappearance blocks the room:** retain the simple no-transfer rule and allow the room to expire; host migration can be designed later if usage justifies it.
- **Cloudflare-specific room hosting creates lock-in:** keep game rules and protocol independent of Durable Object APIs so a future server can reuse them.
- **Host advances during a player's pyramid action:** Durable Object ordering and phase-specific preconditions define a deterministic winner and return a clear stale-action response.

## Delivery Boundary

This design is one implementation project because the game core, protocol, room authority, and online client must agree on one state machine. Work will nevertheless be staged so the extracted local game remains functional before networking is introduced. The detailed sequence, file-level tasks, test-first checkpoints, and deployment steps belong in the implementation plan that follows approval of this specification.
