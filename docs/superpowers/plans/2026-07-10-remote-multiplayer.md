# Remote Multiplayer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add server-authoritative live multiplayer for two to six iPhones while preserving the existing offline pass-the-phone game.

**Architecture:** Convert the repository into a small npm-workspaces monorepo containing a pure deterministic game core, a runtime-validated shared protocol, the existing React PWA, and a Cloudflare Worker with one SQLite-backed Durable Object per room. Online clients render personalized snapshots and submit commands; only the Durable Object owns the deck, validates actions, persists state, and broadcasts updates.

**Tech Stack:** Node.js 20, npm workspaces, TypeScript 5.6+, React 18.3, Vite 5, Vitest 2 for browser/core tests, Vitest 4.1+ with `@cloudflare/vitest-pool-workers` for Worker tests, Zod 4 runtime schemas, Cloudflare Workers/Durable Objects with Wrangler 4, Playwright multi-context browser tests, GitHub Pages, and GitHub Actions.

## Global Constraints

- Live synchronous rooms use sequential Phase One turns and one designated host/dealer.
- Both online and local rounds require two to six players and use one 52-card deck for all three phases.
- Online identity is an anonymous display name plus a same-device reconnect token; there are no accounts or cross-device recovery.
- The host controls pyramid and bus progression; the active player controls only their Phase One turn; eligible players control only their own matching cards.
- The roster locks when a round starts; nobody joins an active round.
- Any disconnected seat makes an active room non-actionable until that seat reconnects or the host ends the round.
- Phase One cards stay private to their owner; Phase Two uses the existing open-table rule.
- The existing offline **Play locally** experience remains installable and usable without a network.
- The first release officially supports modern iPhone Safari and installed iPhone PWAs only.
- Built-in chat, calling, spectators, matchmaking, profiles, history, host migration, and push notifications are outside this implementation.
- The PWA remains hosted at `/Ridemybus/` on GitHub Pages; the room service deploys separately to Cloudflare.
- Reusable reconnect tokens never appear in URLs or logs; WebSocket URLs contain only 30-second single-use tickets.
- Room game, membership, and credential data expires after 24 hours of inactivity; a non-sensitive expiry tombstone remains for seven days.
- Waiting PWA updates activate only from home, lobby, or game-over states.
- Typical accepted commands must render on every connected private-beta phone within one second.
- The approved design is `docs/superpowers/specs/2026-07-10-remote-multiplayer-design.md`.

## File Map

### Repository and workspace configuration

- `package.json` — root workspace commands only.
- `package-lock.json` — one lockfile for every workspace.
- `tsconfig.base.json` — strict shared TypeScript settings.
- `.gitignore` — root and workspace build/test artifacts.
- `.github/workflows/ci.yml` — pull-request and push verification.
- `.github/workflows/deploy.yml` — Pages build plus Cloudflare deployment.

### `packages/game-core`

- `package.json`, `tsconfig.json` — pure package build/test configuration.
- `src/types.ts` — cards, players, authoritative game state, and game actions.
- `src/deck.ts` — deck construction, injected shuffle, and pyramid construction.
- `src/rules.ts` — pure rule evaluation and bus-rider selection.
- `src/reducer.ts` — deterministic transitions with injected IDs and decks.
- `src/dependencies.ts` — `GameDependencies` and reducer factory.
- `src/index.ts` — public package contract.
- `src/*.test.ts` — existing tests plus two-to-six-player and deterministic-dependency coverage.

### `packages/protocol`

- `package.json`, `tsconfig.json` — shared schema package.
- `src/cards.ts` — serialized card/game sub-schemas.
- `src/commands.ts` — client action and command-envelope schemas.
- `src/views.ts` — seat, phase, pause, and personalized room-view schemas.
- `src/http.ts` — create/join/ticket request and response schemas.
- `src/messages.ts` — WebSocket snapshot, acknowledgement, and error schemas.
- `src/errors.ts` — stable room error codes and public messages.
- `src/index.ts` — public schema/type exports and `PROTOCOL_VERSION`.
- `src/*.test.ts` — strict parsing, round-trip, and rejection tests.

### `apps/room-worker`

- `package.json`, `tsconfig.json`, `vitest.config.ts`, `wrangler.jsonc` — Worker configuration, SQLite migration, and Workers-runtime tests.
- `src/index.ts` — public HTTP router and room-code allocation.
- `src/env.ts` — generated/bound environment contract.
- `src/http.ts` — JSON, authorization, CORS, origin, and rate-limit helpers.
- `src/room/RoomObject.ts` — Durable Object fetch/WebSocket/alarm entry points.
- `src/room/state.ts` — persisted room, seat, ticket, tombstone, and idempotency types.
- `src/room/crypto.ts` — random code/token generation and SHA-256 hashing.
- `src/room/membership.ts` — create, join, rename, remove, ticket, and expiry operations.
- `src/room/gameDependencies.ts` — cryptographically secure IDs and shuffle RNG supplied to game-core.
- `src/room/policy.ts` — one permission function shared by projection and command handling.
- `src/room/projection.ts` — authoritative-state-to-personalized-view conversion.
- `src/room/commands.ts` — validated command application and domain errors.
- `src/room/persistence.ts` — storage key, load/save, tombstone, and alarm scheduling.
- `test/*.test.ts` — HTTP, membership, privacy, authorization, WebSocket, eviction, and alarm integration coverage.

### `apps/web`

- Existing Vite/PWA source, public assets, tests, and configuration move here without visual changes first.
- `src/App.tsx` — mode-level application shell.
- `src/local/LocalGameApp.tsx` — existing offline orchestration.
- `src/local/browserGameReducer.ts` — browser dependencies supplied to `game-core`.
- `src/game-ui/types.ts` — presentation-facing actions and view aliases.
- `src/game-ui/localProjection.ts` — local authoritative state to the same safe phase views used online.
- `src/online/api.ts` — typed create/join/ticket HTTP client.
- `src/online/sessionStore.ts` — reconnect-token persistence by room code.
- `src/online/RoomSocket.ts` — validated WebSocket transport and reconnect loop.
- `src/online/useOnlineRoom.ts` — React lifecycle and command API.
- `src/online/OnlineApp.tsx` — online setup/lobby/game routing.
- `src/pwaUpdates.ts` — prompt-mode service-worker update lifecycle.
- `src/screens/HomeScreen.tsx` — online/local entry points.
- `src/screens/CreateRoomScreen.tsx`, `JoinRoomScreen.tsx`, `LobbyScreen.tsx` — room setup.
- `src/screens/ConnectionOverlay.tsx`, `RoomErrorScreen.tsx` — reconnecting, pause, expiry, and version states.
- Existing phase screens are refactored to consume safe views and explicit callbacks instead of full `GameState`.
- `src/**/*.test.tsx` — controller, projection, setup, lobby, permission, and connection UI tests.
- `e2e/multiplayer.spec.ts`, `playwright.config.ts` — multi-phone-context browser acceptance.

---

### Task 1: Establish the npm-workspaces layout without changing behavior

**Files:**
- Create: `tsconfig.base.json`
- Create: `apps/web/package.json`
- Modify: `package.json`
- Modify: `package-lock.json`
- Move: `index.html`, `vite.config.ts`, `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`, `src/`, `public/`, `scripts/` into `apps/web/`

**Interfaces:**
- Consumes: the current root Vite application and its existing npm scripts.
- Produces: workspace `@ridemybus/web`; root commands `npm test`, `npm run build`, and `npm run typecheck` that fan out to workspaces.

- [ ] **Step 1: Record the clean baseline**

Run:

```bash
npm ci
npm test
npm run build
```

Expected: 158 existing game tests pass and Vite writes the production bundle to `dist/`. If the exact test count differs because the existing branch changed, record the passing count in the task notes before moving files.

- [ ] **Step 2: Move the web application with Git-aware operations**

Run:

```bash
mkdir -p apps/web
git mv index.html vite.config.ts tsconfig.json tsconfig.app.json tsconfig.node.json apps/web/
git mv src public scripts apps/web/
```

Expected: Git reports only renames; no source content changes yet.

- [ ] **Step 3: Replace the root package manifest and create the web manifest**

Write root `package.json`:

```json
{
  "name": "ride-the-bus-monorepo",
  "private": true,
  "version": "1.0.0",
  "workspaces": ["packages/*", "apps/*"],
  "scripts": {
    "build": "npm run build --workspaces --if-present",
    "test": "npm run test --workspaces --if-present",
    "typecheck": "npm run typecheck --workspaces --if-present",
    "dev:web": "npm run dev -w @ridemybus/web"
  },
  "engines": { "node": ">=20" }
}
```

Write `apps/web/package.json` using the current dependency versions:

```json
{
  "name": "@ridemybus/web",
  "private": true,
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "typecheck": "tsc -b",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "dependencies": {
    "@fontsource/im-fell-english-sc": "^5.0.0",
    "@fontsource/spectral": "^5.0.0",
    "react": "^18.3.1",
    "react-dom": "^18.3.1"
  },
  "devDependencies": {
    "@types/node": "^22.19.21",
    "@types/react": "^18.3.12",
    "@types/react-dom": "^18.3.1",
    "@vitejs/plugin-react": "^4.3.4",
    "sharp": "^0.35.1",
    "typescript": "^5.6.3",
    "vite": "^5.4.11",
    "vite-plugin-pwa": "^0.21.1",
    "vitest": "^2.1.8"
  }
}
```

Write `tsconfig.base.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "skipLibCheck": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true
  }
}
```

- [ ] **Step 4: Regenerate the workspace lockfile and verify unchanged output**

Run:

```bash
npm install --package-lock-only
npm ci
npm test
npm run build
test -f apps/web/dist/index.html
```

Expected: the existing tests pass; the Pages bundle is now `apps/web/dist/index.html`; the Vite `base` remains `/Ridemybus/`.

- [ ] **Step 5: Commit the structural move**

```bash
git add package.json package-lock.json tsconfig.base.json apps/web
git commit -m "chore: organize project into npm workspaces"
```

### Task 2: Extract the existing rules into `@ridemybus/game-core`

**Files:**
- Create: `packages/game-core/package.json`
- Create: `packages/game-core/tsconfig.json`
- Move: `apps/web/src/game/*` to `packages/game-core/src/`
- Modify: all imports under `apps/web/src/` that reference `./game`, `../game`, or `../game/types`
- Modify: `apps/web/package.json`

**Interfaces:**
- Consumes: the existing exports from `apps/web/src/game/index.ts`.
- Produces: package import `@ridemybus/game-core` with the same public names, including `GameState`, `GameAction`, `initialState`, `gameReducer`, deck helpers, and rule helpers.

- [ ] **Step 1: Add a package-resolution smoke test before moving code**

Create `apps/web/src/gameCoreImport.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { STAGE_ORDER } from '@ridemybus/game-core';

describe('@ridemybus/game-core', () => {
  it('exports the shared stage order', () => {
    expect(STAGE_ORDER).toEqual(['colour', 'highLow', 'insideOutside', 'suit']);
  });
});
```

- [ ] **Step 2: Run the smoke test and confirm the package is absent**

Run:

```bash
npm test -w @ridemybus/web -- --run src/gameCoreImport.test.ts
```

Expected: FAIL because `@ridemybus/game-core` cannot be resolved.

- [ ] **Step 3: Create the package and move the game module**

Run:

```bash
mkdir -p packages/game-core/src
git mv apps/web/src/game/* packages/game-core/src/
rmdir apps/web/src/game
```

Write `packages/game-core/package.json`:

```json
{
  "name": "@ridemybus/game-core",
  "private": true,
  "version": "1.0.0",
  "type": "module",
  "exports": { ".": "./src/index.ts" },
  "scripts": {
    "build": "tsc -p tsconfig.json",
    "typecheck": "tsc -p tsconfig.json",
    "test": "vitest run"
  },
  "devDependencies": {
    "typescript": "^5.6.3",
    "vitest": "^2.1.8"
  }
}
```

Write `packages/game-core/tsconfig.json`:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "lib": ["ES2022", "DOM"],
    "noEmit": true,
    "types": ["vitest/globals"]
  },
  "include": ["src"]
}
```

Add `"@ridemybus/game-core": "*"` to `apps/web/package.json` dependencies. Replace web imports with package imports; use type-only imports where the existing import is type-only.

- [ ] **Step 4: Regenerate and verify the package boundary**

Run:

```bash
npm install --package-lock-only
npm test
npm run typecheck
npm run build
rg "src/game|\.\./game|\./game" apps/web/src
```

Expected: all tests and builds pass; the final search prints no imports into the old location.

- [ ] **Step 5: Commit the extracted core**

```bash
git add package.json package-lock.json apps/web packages/game-core
git commit -m "refactor: extract shared game core workspace"
```

### Task 3: Make game transitions deterministic and enforce the deck-safe roster

**Files:**
- Create: `packages/game-core/src/dependencies.ts`
- Create: `apps/web/src/local/browserGameReducer.ts`
- Modify: `packages/game-core/src/reducer.ts`
- Modify: `packages/game-core/src/types.ts`
- Modify: `packages/game-core/src/index.ts`
- Modify: `packages/game-core/src/reducer.test.ts`
- Modify: `apps/web/src/App.tsx`
- Modify: `apps/web/src/screens/RosterScreen.tsx`

**Interfaces:**
- Consumes: `freshDeck(rng)`, `GameState`, and `GameAction`.
- Produces: `GameDependencies`, `reduceGame(state, action, dependencies)`, `createGameReducer(dependencies)`, `MIN_PLAYERS = 2`, and `MAX_PLAYERS = 6`.

- [ ] **Step 1: Write failing dependency and roster-limit tests**

Add to `packages/game-core/src/reducer.test.ts`:

```ts
import { createGameReducer, MAX_PLAYERS, MIN_PLAYERS } from './index';

it('uses injected player ids and deck order', () => {
  const deck = buildDeck().reverse();
  const ids = ['injected-id', 'injected-id-2'];
  const reduce = createGameReducer({
    createPlayerId: () => ids.shift()!,
    createDeck: () => deck,
  });
  const withPlayer = reduce(initialState, { type: 'ADD_PLAYER', name: ' Alice ' });
  const withTwo = reduce(withPlayer, { type: 'ADD_PLAYER', name: 'Bob' });
  const started = reduce(withTwo, { type: 'START_GAME' });
  expect(withPlayer.players[0]).toEqual({ id: 'injected-id', name: 'Alice' });
  expect(started.deck).toEqual(deck);
});

it(`requires ${MIN_PLAYERS} through ${MAX_PLAYERS} players`, () => {
  const reduce = createGameReducer({
    createPlayerId: (() => { let id = 0; return () => `p${id++}`; })(),
    createDeck: buildDeck,
  });
  const one = reduce(initialState, { type: 'ADD_PLAYER', name: 'Solo' });
  expect(reduce(one, { type: 'START_GAME' }).phase).toBe('roster');
  let six = initialState;
  for (let i = 0; i < MAX_PLAYERS; i += 1) {
    six = reduce(six, { type: 'ADD_PLAYER', name: `P${i + 1}` });
  }
  expect(reduce(six, { type: 'START_GAME' }).phase).toBe('handoff');
  expect(reduce(six, { type: 'ADD_PLAYER', name: 'P7' })).toBe(six);
});
```

- [ ] **Step 2: Run the focused tests and confirm missing exports**

Run:

```bash
npm test -w @ridemybus/game-core -- --run src/reducer.test.ts
```

Expected: FAIL because `createGameReducer`, `MIN_PLAYERS`, and `MAX_PLAYERS` are not defined.

- [ ] **Step 3: Inject dependencies and remove the emergency second deck**

Write `packages/game-core/src/dependencies.ts`:

```ts
import type { Card, GameAction, GameState } from './types';
import { gameReducerWithDependencies } from './reducer';

export interface GameDependencies {
  createPlayerId(): string;
  createDeck(): Card[];
}

export type GameReducer = (state: GameState, action: GameAction) => GameState;

export function reduceGame(
  state: GameState,
  action: GameAction,
  dependencies: GameDependencies,
): GameState {
  return gameReducerWithDependencies(state, action, dependencies);
}

export function createGameReducer(dependencies: GameDependencies): GameReducer {
  return (state, action) => reduceGame(state, action, dependencies);
}
```

In `deck.ts`, require an RNG argument for `freshDeck(rng)` and remove its `Math.random` default. Update deck tests to pass a deterministic seeded RNG explicitly. In `reducer.ts`, export `gameReducerWithDependencies`, replace `crypto.randomUUID()` with `dependencies.createPlayerId()`, and replace both `freshDeck()` calls with `dependencies.createDeck()`. Add:

```ts
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;
```

Reject a seventh `ADD_PLAYER` and reject `START_GAME` outside the inclusive range. In `NEXT_PYRAMID`, take the next ten cards from the original deck; if fewer than ten remain, return the unchanged state because that state violates the roster invariant. Delete the fresh-deck fallback.

Write `apps/web/src/local/browserGameReducer.ts`:

```ts
import { createGameReducer, freshDeck } from '@ridemybus/game-core';

export const browserGameReducer = createGameReducer({
  createPlayerId: () => crypto.randomUUID(),
  createDeck: () => freshDeck(Math.random),
});
```

Use `browserGameReducer` from the local React reducer. Set `canStart` to `players.length >= MIN_PLAYERS && players.length <= MAX_PLAYERS`; disable adding at six and show “2–6 players” in the roster helper copy.

- [ ] **Step 4: Update single-player fixtures and verify six-player deck consumption**

Convert reducer tests that start a round to two-player fixtures. Add a full six-player fixture that completes Phase One, all 15 pyramid cards, and all 10 bus cards, then asserts `dealCursor === 49` and no card ID repeats.

Run:

```bash
npm test -w @ridemybus/game-core
npm test -w @ridemybus/web
npm run build
```

Expected: all tests pass; no game-core source references `crypto`, `Math.random`, or browser globals.

- [ ] **Step 5: Commit deterministic authority boundaries**

```bash
git add packages/game-core apps/web package-lock.json
git commit -m "refactor: inject game randomness and enforce roster limits"
```

### Task 4: Define the strict shared room protocol

**Files:**
- Create: `packages/protocol/package.json`
- Create: `packages/protocol/tsconfig.json`
- Create: `packages/protocol/src/cards.ts`
- Create: `packages/protocol/src/commands.ts`
- Create: `packages/protocol/src/views.ts`
- Create: `packages/protocol/src/http.ts`
- Create: `packages/protocol/src/messages.ts`
- Create: `packages/protocol/src/errors.ts`
- Create: `packages/protocol/src/index.ts`
- Create: `packages/protocol/src/protocol.test.ts`
- Modify: `package-lock.json`

**Interfaces:**
- Consumes: serialized card/rule shapes from `@ridemybus/game-core`.
- Produces: `PROTOCOL_VERSION = 1`, `CommandEnvelopeSchema`, `RoomViewSchema`, HTTP schemas, `ServerMessageSchema`, `RoomErrorCodeSchema`, and inferred TypeScript types.

- [ ] **Step 1: Write strict parsing tests**

Create `packages/protocol/src/protocol.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  CommandEnvelopeSchema,
  CreateRoomRequestSchema,
  PROTOCOL_VERSION,
  RoomErrorCodeSchema,
} from './index';

describe('room protocol', () => {
  it('parses a versioned guess command', () => {
    expect(CommandEnvelopeSchema.parse({
      type: 'command',
      protocolVersion: PROTOCOL_VERSION,
      clientCommandId: 'cmd-1',
      expectedRevision: 4,
      action: { type: 'guess', guess: 'red' },
    }).action).toEqual({ type: 'guess', guess: 'red' });
  });

  it('rejects unknown command fields', () => {
    expect(() => CommandEnvelopeSchema.parse({
      type: 'command',
      protocolVersion: PROTOCOL_VERSION,
      clientCommandId: 'cmd-1',
      expectedRevision: 4,
      action: { type: 'flip_bus', busIndex: 0, deck: ['AS'] },
    })).toThrow();
  });

  it('normalizes no input at the schema boundary', () => {
    expect(() => CreateRoomRequestSchema.parse({
      protocolVersion: PROTOCOL_VERSION,
      displayName: '   ',
    })).toThrow();
  });

  it('contains stable public error codes', () => {
    expect(RoomErrorCodeSchema.parse('ACTION_STALE')).toBe('ACTION_STALE');
  });
});
```

- [ ] **Step 2: Run the tests and confirm the package is absent**

Run:

```bash
npm test -w @ridemybus/protocol
```

Expected: npm reports that workspace `@ridemybus/protocol` does not exist.

- [ ] **Step 3: Create the protocol workspace and command schemas**

Write `packages/protocol/package.json` with `zod` version `^4.0.0`, workspace dependency `@ridemybus/game-core: "*"`, TypeScript `^5.6.3`, and Vitest `^2.1.8`. Use the same `build`, `typecheck`, and `test` scripts as game-core.

In `commands.ts`, define a strict discriminated union containing exactly:

```ts
export const CommandActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('rename_self'), name: DisplayNameSchema }).strict(),
  z.object({ type: z.literal('remove_player'), seatId: IdSchema }).strict(),
  z.object({ type: z.literal('start_game') }).strict(),
  z.object({ type: z.literal('begin_turn') }).strict(),
  z.object({ type: z.literal('guess'), guess: GuessSchema }).strict(),
  z.object({ type: z.literal('advance_stage') }).strict(),
  z.object({ type: z.literal('flip_pyramid'), pyramidCardId: IdSchema }).strict(),
  z.object({
    type: z.literal('lay_down'),
    pyramidCardId: IdSchema,
    cardId: IdSchema,
    targetId: IdSchema,
  }).strict(),
  z.object({ type: z.literal('next_pyramid'), pyramidCardId: IdSchema }).strict(),
  z.object({ type: z.literal('flip_bus'), busIndex: z.number().int().min(0).max(9) }).strict(),
  z.object({ type: z.literal('next_bus'), busIndex: z.number().int().min(0).max(9) }).strict(),
  z.object({ type: z.literal('play_again') }).strict(),
  z.object({ type: z.literal('return_lobby') }).strict(),
  z.object({ type: z.literal('end_round') }).strict(),
]);

export const CommandEnvelopeSchema = z.object({
  type: z.literal('command'),
  protocolVersion: z.literal(1),
  clientCommandId: IdSchema,
  expectedRevision: z.number().int().nonnegative(),
  action: CommandActionSchema,
}).strict();
```

Export `AllowedActionSchema` from the action type literals. Define `DisplayNameSchema` as trimmed 1–32 character text and `IdSchema` as 1–128 URL-safe characters.

- [ ] **Step 4: Define complete view, HTTP, message, and error schemas**

`views.ts` must export strict schemas for `SeatView`, `PauseView`, and the five game-view variants:

```ts
export const GameViewSchema = z.discriminatedUnion('phase', [
  HandoffGameViewSchema,
  PlayingGameViewSchema,
  PyramidGameViewSchema,
  BusGameViewSchema,
  GameOverGameViewSchema,
]);

export const RoomViewSchema = z.object({
  protocolVersion: z.literal(1),
  roomCode: RoomCodeSchema,
  revision: z.number().int().nonnegative(),
  status: z.enum(['lobby', 'active', 'complete']),
  selfSeatId: IdSchema,
  hostSeatId: IdSchema,
  seats: z.array(SeatViewSchema).min(1).max(6),
  pause: PauseViewSchema,
  allowedActions: z.array(AllowedActionSchema),
  game: GameViewSchema.nullable(),
}).strict();
```

The handoff and playing views contain an owner-only `ownHand`. The playing view also contains `activePlayerId`, `activePlayerName`, `stage`, `stageId`, four `Card | null` active-turn slots, `revealedCount`, and nullable public `stageResult`. The pyramid view contains all players, all public hands, pyramid rows, and `flipIndex`. The bus view contains rider, bus cards, and `busIndex`. The game-over view contains rider and the `nobodyRode` flag.

HTTP schemas cover create `{ protocolVersion, displayName }`, join, reconnect authorization, and ticket responses. Server messages are strict `snapshot`, `ack`, and `error` variants. Define the exact error enum from the design and a `PUBLIC_ERROR_MESSAGE` record with one non-technical sentence per code.

Run:

```bash
npm install --package-lock-only
npm test -w @ridemybus/protocol
npm run typecheck
```

Expected: protocol tests pass and TypeScript derives all exported message types from schemas with `z.infer`.

- [ ] **Step 5: Commit the protocol contract**

```bash
git add packages/protocol package-lock.json package.json
git commit -m "feat: define multiplayer room protocol"
```

### Task 5: Create persisted room membership and credential operations

**Files:**
- Create: `apps/room-worker/package.json`
- Create: `apps/room-worker/tsconfig.json`
- Create: `apps/room-worker/vitest.config.ts`
- Create: `apps/room-worker/wrangler.jsonc`
- Create: `apps/room-worker/src/env.ts`
- Create: `apps/room-worker/src/index.ts`
- Create: `apps/room-worker/src/room/RoomObject.ts`
- Create: `apps/room-worker/src/room/state.ts`
- Create: `apps/room-worker/src/room/crypto.ts`
- Create: `apps/room-worker/src/room/membership.ts`
- Create: `apps/room-worker/test/membership.test.ts`
- Create: `apps/room-worker/test/tsconfig.json`
- Modify: `package-lock.json`

**Interfaces:**
- Consumes: `PROTOCOL_VERSION`, `RoomErrorCode`, `GameState`, and Cloudflare Web Crypto.
- Produces: `StoredRoom`, `SeatState`, `TicketState`, `createRoomState`, `joinRoom`, `renameSeat`, `removeSeat`, `issueTicket`, `consumeTicket`, `expireRoom`, `randomToken`, and `sha256`.

- [ ] **Step 1: Write membership and secret-storage tests**

Create `test/membership.test.ts` with fixed `now = 1_000_000` and assertions that:

```ts
it('creates one host and stores only the reconnect-token hash', async () => {
  const created = await createRoomState('ABC234', 'Alice', now);
  expect(created.room.hostSeatId).toBe(created.seat.id);
  expect(created.room.seats[0].reconnectTokenHash).not.toBe(created.reconnectToken);
  expect(JSON.stringify(created.room)).not.toContain(created.reconnectToken);
  expect(created.room.expiresAt).toBe(now + 86_400_000);
});

it('rejects duplicate names case-insensitively and a seventh seat', async () => {
  let room = (await createRoomState('ABC234', 'Alice', now)).room;
  await expect(joinRoom(room, ' alice ', now)).rejects.toMatchObject({ code: 'NAME_TAKEN' });
  for (const name of ['Bob', 'Cam', 'Dee', 'Eve', 'Fox']) {
    room = (await joinRoom(room, name, now)).room;
  }
  await expect(joinRoom(room, 'Gia', now)).rejects.toMatchObject({ code: 'ROOM_FULL' });
});

it('issues a 30-second one-use socket ticket', async () => {
  const created = await createRoomState('ABC234', 'Alice', now);
  const issued = await issueTicket(created.room, created.reconnectToken, now);
  const consumed = await consumeTicket(issued.room, issued.ticket, now + 29_999);
  expect(consumed).toMatchObject({
    seatId: created.seat.id,
  });
  await expect(consumeTicket(consumed.room, issued.ticket, now + 29_999))
    .rejects.toMatchObject({ code: 'INVALID_CREDENTIAL' });

  const expiring = await issueTicket(consumed.room, created.reconnectToken, now);
  await expect(consumeTicket(expiring.room, expiring.ticket, now + 30_000))
    .rejects.toMatchObject({ code: 'TICKET_EXPIRED' });
});
```

- [ ] **Step 2: Run the Worker tests and confirm missing configuration**

Run:

```bash
npm test -w @ridemybus/room-worker
```

Expected: npm reports that the Worker workspace does not exist.

- [ ] **Step 3: Scaffold the Workers-runtime test workspace**

Use `wrangler` `^4.0.0`, `vitest` `^4.1.0`, `@cloudflare/workers-types`, and `@cloudflare/vitest-pool-workers` as Worker dev dependencies. Add workspace dependencies on game-core and protocol. Add scripts `"dev": "wrangler dev"`, `"build": "wrangler deploy --dry-run --outdir dist"`, `"deploy": "wrangler deploy"`, `"test": "vitest run"`, and `"typecheck": "tsc -p tsconfig.json"`. Include `@cloudflare/workers-types` in the source tsconfig types and `@cloudflare/vitest-pool-workers/types` in the test tsconfig types. Configure `vitest.config.ts` with:

```ts
import { cloudflareTest } from '@cloudflare/vitest-pool-workers';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [cloudflareTest({ wrangler: { configPath: './wrangler.jsonc' } })],
  test: { include: ['test/**/*.test.ts'] },
});
```

Configure `wrangler.jsonc`:

```jsonc
{
  "$schema": "../../node_modules/wrangler/config-schema.json",
  "name": "ride-the-bus-rooms",
  "main": "src/index.ts",
  "compatibility_date": "2026-07-10",
  "durable_objects": {
    "bindings": [{ "name": "ROOMS", "class_name": "RoomObject" }]
  },
  "migrations": [{ "tag": "v1", "new_sqlite_classes": ["RoomObject"] }],
  "vars": {
    "ALLOWED_ORIGINS": "http://localhost:5173,https://strikeadeal.github.io"
  }
}
```

Create a compilable Worker entry point so Workers-runtime tests can load before public routes exist. Write `src/room/RoomObject.ts`:

```ts
import { DurableObject } from 'cloudflare:workers';
import type { Env } from '../env';

export class RoomObject extends DurableObject<Env> {
  async fetch(): Promise<Response> {
    return new Response('Not found', { status: 404 });
  }
}
```

Write `src/index.ts`:

```ts
import type { Env } from './env';

export { RoomObject } from './room/RoomObject';

export default {
  async fetch(): Promise<Response> {
    return new Response('Not found', { status: 404 });
  },
} satisfies ExportedHandler<Env>;
```

Define `Env` with `ROOMS: DurableObjectNamespace` and `ALLOWED_ORIGINS: string`.

- [ ] **Step 4: Implement bounded room state and credential operations**

Define serializable arrays rather than Maps:

```ts
export interface SeatState {
  id: string;
  name: string;
  reconnectTokenHash: string;
  joinedAt: number;
  socketId: string | null;
  offlineSince: number | null;
  pauseVisibleAt: number | null;
}

export interface StoredRoom {
  schemaVersion: 1;
  protocolVersion: 1;
  code: string;
  status: 'lobby' | 'active' | 'complete' | 'expired';
  revision: number;
  hostSeatId: string;
  seats: SeatState[];
  game: GameState | null;
  tickets: TicketState[];
  processedCommands: ProcessedCommand[];
  updatedAt: number;
  expiresAt: number;
  expiredAt: number | null;
}
```

Generate 32 random bytes with `crypto.getRandomValues`, encode base64url, hash with `crypto.subtle.digest('SHA-256', ...)`, and compare hashes with equal-length constant-time byte comparison. New seats begin with `socketId: null` and are considered connected only after WebSocket admission. Keep at most 50 processed commands per seat and discard expired tickets on every ticket operation. Membership functions return new room objects and `RoomDomainError` values; they never mutate input.

Run:

```bash
npm install --package-lock-only
npm test -w @ridemybus/room-worker -- --run test/membership.test.ts
npm run typecheck
```

Expected: membership tests pass in the Workers runtime; serialized room state contains hashes but no raw reconnect token.

- [ ] **Step 5: Commit membership state**

```bash
git add apps/room-worker package.json package-lock.json
git commit -m "feat: add durable room membership state"
```

### Task 6: Project private room views and derive permissions once

**Files:**
- Create: `apps/room-worker/src/room/policy.ts`
- Create: `apps/room-worker/src/room/projection.ts`
- Create: `apps/room-worker/test/projection.test.ts`

**Interfaces:**
- Consumes: `StoredRoom`, viewer seat ID, current time, and protocol view types.
- Produces: `allowedActionsFor(room, seatId)` and `projectRoom(room, seatId, now): RoomView`.

- [ ] **Step 1: Write phase privacy and permission tests**

Build a room fixture with a known deck and Alice/Bob hands. Assert:

```ts
it('hides Bob’s Phase One cards from Alice and omits the deck for everyone', () => {
  const aliceView = projectRoom(playingRoom, aliceId, now);
  const bobCardIds = playingRoom.game!.revealed.map(card => card.id);
  const serialized = JSON.stringify(aliceView);
  for (const id of bobCardIds) expect(serialized).not.toContain(id);
  expect(serialized).not.toContain('dealCursor');
  expect(serialized).not.toContain('reconnectTokenHash');
});

it('shows all remaining hands when the pyramid starts', () => {
  const view = projectRoom(pyramidRoom, aliceId, now);
  expect(view.game?.phase).toBe('pyramid');
  if (view.game?.phase !== 'pyramid') throw new Error('expected pyramid');
  expect(view.game.hands[bobId]).toEqual(pyramidRoom.game!.hands[bobId]);
});

it('gives only the active player Phase One controls', () => {
  expect(allowedActionsFor(playingRoom, bobId)).toContain('guess');
  expect(allowedActionsFor(playingRoom, aliceId)).not.toContain('guess');
});
```

- [ ] **Step 2: Run the focused test and confirm missing functions**

Run:

```bash
npm test -w @ridemybus/room-worker -- --run test/projection.test.ts
```

Expected: FAIL because `projectRoom` and `allowedActionsFor` do not exist.

- [ ] **Step 3: Implement one phase-aware policy function**

Return action names only when domain preconditions hold. Lobby host actions are `remove_player` and `start_game`; all seats may `rename_self`. During Phase One, only the active seat receives `begin_turn`, `guess`, or `advance_stage` as appropriate. During pyramid, only the host receives flip/next and matching holders receive `lay_down`. During bus, only the host receives flip/next. Game-over host actions are `play_again` when every seat is connected and `return_lobby` at any time. While an active room is paused, remove every gameplay action but retain `end_round` for the host so the room cannot become permanently trapped by an intentional departure. The host also receives `end_round` during every connected active phase.

Use this signature:

```ts
export function allowedActionsFor(room: StoredRoom, seatId: string): AllowedAction[];
```

- [ ] **Step 4: Implement strict personalized projection**

Map every phase explicitly with an exhaustive switch. Map each public seat’s `connected` flag from `socketId !== null`. For handoff/Phase One, include `ownHand` from only the viewer’s stored or in-progress hand. Construct four active-turn card slots; include real cards only when `seatId` is the active/owning seat and use `null` for every secret slot otherwise. Include `revealedCount` publicly. Compute pause as:

```ts
const offlineSeats = room.seats.filter(seat => seat.offlineSince !== null);
const pause = {
  active: room.status === 'active' && offlineSeats.length > 0,
  mode: offlineSeats.some(seat => seat.pauseVisibleAt !== null && now >= seat.pauseVisibleAt)
    ? 'blocked' as const
    : 'grace' as const,
  offlineSeatIds: offlineSeats.map(seat => seat.id),
};
```

Validate the return value with `RoomViewSchema.parse(view)` in development/tests before returning it. Run the focused test, the protocol tests, and type checking.

Expected: all privacy and permission assertions pass; a serialized Phase One spectator view contains no secret card IDs.

- [ ] **Step 5: Commit the view boundary**

```bash
git add apps/room-worker/src/room apps/room-worker/test/projection.test.ts
git commit -m "feat: project private multiplayer room views"
```

### Task 7: Apply authorized room commands with idempotency and semantic staleness

**Files:**
- Create: `apps/room-worker/src/room/gameDependencies.ts`
- Create: `apps/room-worker/src/room/commands.ts`
- Create: `apps/room-worker/test/commands.test.ts`
- Modify: `apps/room-worker/src/room/policy.ts`

**Interfaces:**
- Consumes: `StoredRoom`, authenticated seat ID, `CommandEnvelope`, `GameDependencies`, `freshDeck(rng)`, and `allowedActionsFor`.
- Produces: `applyRoomCommand(room, seatId, command, dependencies, now): CommandResult` where the result is either accepted `{ room, duplicate, revision }` or rejected `{ room, duplicate, code, message }`.

- [ ] **Step 1: Write authorization, concurrency, and duplicate tests**

Cover these exact cases:

```ts
it('rejects a spectator guess without changing revision', () => {
  const result = applyRoomCommand(room, spectatorId, guessCommand, deps, now);
  expect(result).toMatchObject({ ok: false, code: 'ACTION_FORBIDDEN' });
  expect(result.room.revision).toBe(room.revision);
});

it('returns the first outcome for a duplicate command id', () => {
  const first = applyRoomCommand(room, activeId, guessCommand, deps, now);
  if (!first.ok) throw new Error('first command must pass');
  const second = applyRoomCommand(first.room, activeId, guessCommand, deps, now + 1);
  expect(second).toMatchObject({ ok: true, duplicate: true, revision: first.revision });
});

it('does not reconsider a previously rejected command id', () => {
  const first = applyRoomCommand(room, spectatorId, guessCommand, deps, now);
  expect(first).toMatchObject({ ok: false, code: 'ACTION_FORBIDDEN' });
  const second = applyRoomCommand(first.room, spectatorId, guessCommand, deps, now + 1);
  expect(second).toMatchObject({
    ok: false,
    duplicate: true,
    code: 'ACTION_FORBIDDEN',
  });
});

it('accepts two valid lay-downs based on the same global revision', () => {
  const first = applyRoomCommand(pyramidRoom, aliceId, aliceLay, deps, now);
  if (!first.ok) throw new Error('Alice lay must pass');
  const second = applyRoomCommand(first.room, bobId, bobLay, deps, now + 1);
  expect(second.ok).toBe(true);
});

it('rejects a lay-down processed after the host advances', () => {
  const advanced = applyRoomCommand(pyramidRoom, hostId, nextPyramid, deps, now);
  if (!advanced.ok) throw new Error('advance must pass');
  expect(applyRoomCommand(advanced.room, aliceId, aliceLay, deps, now + 1))
    .toMatchObject({ ok: false, code: 'ACTION_STALE' });
});

it('rejects assigning pyramid drinks to the acting player', () => {
  const selfTarget = {
    ...aliceLay,
    action: { ...aliceLay.action, targetId: aliceId },
  };
  expect(applyRoomCommand(pyramidRoom, aliceId, selfTarget, deps, now))
    .toMatchObject({ ok: false, code: 'ACTION_INVALID' });
});
```

- [ ] **Step 2: Run the command tests and verify failure**

Run:

```bash
npm test -w @ridemybus/room-worker -- --run test/commands.test.ts
```

Expected: FAIL because `applyRoomCommand` is missing.

- [ ] **Step 3: Map room commands to deterministic game actions**

Use one exhaustive switch. `start_game` copies current seats into a fresh `initialState.players`, dispatches `START_GAME`, and sets room status `active`. Map Phase One, pyramid, and bus actions to the corresponding game-core actions after policy checks. Validate `pyramidCardId` and `busIndex` against current state before dispatch. `end_round` returns to lobby with `game: null`; `play_again` retains the locked roster; `return_lobby` unlocks and clears the game.

Write `gameDependencies.ts` so production shuffling is also injected:

```ts
import { freshDeck, type GameDependencies } from '@ridemybus/game-core';

function secureRandom(): number {
  const value = new Uint32Array(1);
  crypto.getRandomValues(value);
  return value[0] / 0x1_0000_0000;
}

export const workerGameDependencies: GameDependencies = {
  createPlayerId: () => crypto.randomUUID(),
  createDeck: () => freshDeck(secureRandom),
};
```

Pass `workerGameDependencies` from `RoomObject` to production command application; tests continue passing fixed dependencies.

Use a domain error helper rather than throwing unknown errors:

```ts
function reject(room: StoredRoom, code: RoomErrorCode): CommandRejected {
  return { ok: false, room, duplicate: false, code, message: PUBLIC_ERROR_MESSAGE[code] };
}
```

- [ ] **Step 4: Persist bounded idempotency outcomes and verify all transitions**

Record the code/revision outcome of every parsed command, including domain rejection, and keep only the most recent 50 entries per seat. Persisting a rejected outcome does not increment the public room revision. On acceptance, increment revision once, refresh `updatedAt` and `expiresAt`, and record the accepted revision. A duplicate returns its recorded accepted or rejected outcome without re-running policy or game-core. Treat global revision differences as stale for all commands except a `lay_down` whose referenced current pyramid card and held card are still valid.

Run:

```bash
npm test -w @ridemybus/room-worker -- --run test/commands.test.ts
npm test -w @ridemybus/game-core
npm run typecheck
```

Expected: command tests and existing core tests pass.

- [ ] **Step 5: Commit authoritative commands**

```bash
git add apps/room-worker/src/room apps/room-worker/test/commands.test.ts
git commit -m "feat: authorize multiplayer room commands"
```

### Task 8: Expose create, join, and single-use ticket HTTP endpoints

**Files:**
- Modify: `apps/room-worker/src/index.ts`
- Create: `apps/room-worker/src/http.ts`
- Modify: `apps/room-worker/src/room/RoomObject.ts`
- Create: `apps/room-worker/src/room/persistence.ts`
- Create: `apps/room-worker/test/http.test.ts`
- Modify: `apps/room-worker/src/env.ts`

**Interfaces:**
- Consumes: `Env.ROOMS`, protocol HTTP schemas, membership operations, and storage key `room:v1`.
- Produces: `POST /rooms`, `POST /rooms/:code/join`, `POST /rooms/:code/socket-ticket`, and `GET /health`.

- [ ] **Step 1: Write external HTTP contract tests**

Using `SELF` from `cloudflare:test`, assert:

```ts
it('creates a room and joins a second player', async () => {
  const created = await SELF.fetch('https://rooms.test/rooms', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: ALLOWED_ORIGIN },
    body: JSON.stringify({ protocolVersion: 1, displayName: 'Alice' }),
  });
  expect(created.status).toBe(201);
  const host = CreateRoomResponseSchema.parse(await created.json());
  expect(host.roomCode).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);

  const joined = await SELF.fetch(`https://rooms.test/rooms/${host.roomCode}/join`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: ALLOWED_ORIGIN },
    body: JSON.stringify({ protocolVersion: 1, displayName: 'Bob' }),
  });
  expect(joined.status).toBe(201);
});

it('exchanges a reconnect token for a single-use ticket', async () => {
  const response = await SELF.fetch(`https://rooms.test/rooms/${roomCode}/socket-ticket`, {
    method: 'POST',
    headers: { authorization: `Bearer ${reconnectToken}`, origin: ALLOWED_ORIGIN },
  });
  expect(SocketTicketResponseSchema.parse(await response.json()).expiresInMs).toBe(30_000);
});
```

Also assert 400 for invalid JSON/schema, 401 for invalid credentials, 403 for an unapproved origin, 404 for an unknown room, 409 for duplicate names, and 426 for a protocol mismatch.

- [ ] **Step 2: Run the HTTP tests and confirm the Worker entry point is missing**

Run:

```bash
npm test -w @ridemybus/room-worker -- --run test/http.test.ts
```

Expected: FAIL because the scaffolded Worker returns 404 for every public route.

- [ ] **Step 3: Implement strict public routing and code allocation**

Export the Worker handler and Durable Object class from `src/index.ts`. Generate six-character codes from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`. For `POST /rooms`, try at most eight generated codes; call the named object’s internal `/initialize` route and retry only on `409 CODE_IN_USE`. Return `503 SERVER_UNAVAILABLE` after eight collisions.

`src/http.ts` must provide:

```ts
export function json(data: unknown, status = 200, origin?: string): Response;
export async function parseJson<T>(request: Request, schema: z.ZodType<T>): Promise<T>;
export function bearerToken(request: Request): string;
export function assertAllowedOrigin(request: Request, env: Env): string;
export function roomErrorResponse(error: unknown, origin?: string): Response;
```

Allow `OPTIONS` preflight only for configured origins and methods. Add `cache-control: no-store`, `x-content-type-options: nosniff`, and a specific `access-control-allow-origin` value; never use `*`.

- [ ] **Step 4: Implement internal RoomObject membership routes and storage**

Use `ctx.storage.get<StoredRoom>('room:v1')` and `put` after every accepted internal operation. Internal routes are `/initialize`, `/join`, and `/ticket`; the public Worker is their only caller. Return protocol-validated JSON responses containing `roomCode`, `seatId`, raw reconnect token only at create/join time, and a personalized snapshot.

Run:

```bash
npm test -w @ridemybus/room-worker -- --run test/http.test.ts
npm run typecheck
```

Expected: all HTTP status, schema, origin, and credential tests pass.

- [ ] **Step 5: Commit the HTTP room service**

```bash
git add apps/room-worker/src apps/room-worker/test/http.test.ts
git commit -m "feat: expose multiplayer room endpoints"
```

### Task 9: Add hibernating WebSockets, persistence, presence, and expiry

**Files:**
- Modify: `apps/room-worker/src/room/RoomObject.ts`
- Modify: `apps/room-worker/src/room/persistence.ts`
- Modify: `apps/room-worker/src/room/state.ts`
- Create: `apps/room-worker/test/websocket.test.ts`
- Create: `apps/room-worker/test/lifecycle.test.ts`

**Interfaces:**
- Consumes: single-use socket tickets, `CommandEnvelopeSchema`, `applyRoomCommand`, `projectRoom`, Durable Object storage/alarms, and Hibernation WebSocket APIs.
- Produces: `GET /rooms/:code/socket?ticket=...`, validated command processing, personalized broadcasts, reconnection replacement, pause state, eviction recovery, 24-hour expiry, and seven-day tombstone deletion.

- [ ] **Step 1: Write WebSocket command and privacy integration tests**

Create two seats through `SELF`, exchange both tokens for tickets, and upgrade both sockets. Test:

```ts
it('broadcasts personalized snapshots after an accepted command', async () => {
  const host = await connectSeat(hostTicket);
  const guest = await connectSeat(guestTicket);
  host.send(JSON.stringify(startGameCommand));

  const hostMessages = await nextMessages(host, 2);
  const guestMessages = await nextMessages(guest, 1);
  const hostSnapshot = hostMessages.map(parseServerMessage).find(m => m.type === 'snapshot');
  const guestSnapshot = guestMessages.map(parseServerMessage).find(m => m.type === 'snapshot');

  expect(hostSnapshot?.view.revision).toBe(guestSnapshot?.view.revision);
  expect(JSON.stringify(guestSnapshot)).not.toContain('reconnectTokenHash');
});

it('rejects a malformed socket command without mutating the room', async () => {
  const before = await readRoom(roomCode);
  socket.send('{"type":"command","deck":["AS"]}');
  expect(parseServerMessage(await nextMessage(socket))).toMatchObject({
    type: 'error', code: 'INVALID_MESSAGE',
  });
  expect((await readRoom(roomCode)).revision).toBe(before.revision);
});
```

- [ ] **Step 2: Write presence, replacement, eviction, and alarm tests**

Use `runInDurableObject`, `evictDurableObject`, and fake time where supported. Assert that closing a guest socket immediately produces `pause.active: true`, `pause.mode: 'grace'`, and no allowed actions; the alarm changes the pause to `blocked` after five seconds; reconnect clears it. Assert a second socket for one seat receives the seat while the old socket closes. Evict the object, reconnect, and compare revision/game state. Advance time 24 hours to verify sensitive room data becomes a tombstone, then seven days to verify it is deleted.

```ts
it('pauses immediately and exposes the blocked state after five seconds', async () => {
  guest.close(1000, 'network lost');
  expect((await nextSnapshot(host)).view.pause).toMatchObject({ active: true, mode: 'grace' });
  await runRoomAlarmAt(roomCode, now + 5_000);
  expect((await nextSnapshot(host)).view.pause).toMatchObject({
    active: true,
    mode: 'blocked',
    offlineSeatIds: [guestSeatId],
  });
});

it('ignores the replaced socket close event', async () => {
  const replacement = await connectSeat(await ticketFor(guestSession));
  await waitForClose(guest);
  expect((await nextSnapshot(replacement)).view.pause.active).toBe(false);
});
```

- [ ] **Step 3: Run the lifecycle tests and confirm missing WebSocket behavior**

Run:

```bash
npm test -w @ridemybus/room-worker -- --run test/websocket.test.ts test/lifecycle.test.ts
```

Expected: FAIL because socket upgrade, handlers, and alarms are not implemented.

- [ ] **Step 4: Implement Hibernation WebSocket handlers**

In the `RoomObject` constructor, call `ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))` and use `ctx.blockConcurrencyWhile` to load room storage, compare persisted seat socket IDs with `ctx.getWebSockets()` attachments, and mark any missing connection offline. Hibernating sockets remain present and therefore stay connected; sockets lost in a crash cannot leave a false connected flag behind.

In `RoomObject.fetch`, consume the ticket before constructing `WebSocketPair`, close an older socket tagged with the same seat ID, attach this serializable value, and accept the server socket:

```ts
interface SocketAttachment {
  seatId: string;
  socketId: string;
  protocolVersion: 1;
}

const socketId = crypto.randomUUID();
server.serializeAttachment({ seatId, socketId, protocolVersion: 1 });
this.ctx.acceptWebSocket(server, [`seat:${seatId}`]);
```

Implement `webSocketMessage` to parse `CommandEnvelopeSchema`, load state, call `applyRoomCommand`, save the returned state for both accepted commands and recorded domain rejections, send `ack` or an `error` containing the sender’s latest personalized snapshot, and broadcast snapshots only when the public room view changed. The broadcast loops over `ctx.getWebSockets()`, deserializes each attachment, projects for that seat, validates `ServerMessageSchema`, and sends JSON. Do not broadcast an authoritative object or reuse one seat’s serialized snapshot for another.

On admission, write the new `socketId` to the seat before closing any previous socket. Implement close/error handlers that mark a seat offline only when the closing attachment’s `socketId` still equals the seat’s persisted `socketId`; this prevents the replaced socket’s later close event from pausing the new connection. A matching close sets `socketId = null`, `offlineSince = now`, and `pauseVisibleAt = now + 5_000`, saves, schedules the nearest alarm, and broadcasts grace snapshots. A successful socket admission clears both offline fields and broadcasts automatically resumed snapshots.

- [ ] **Step 5: Implement alarm scheduling and verify hibernation recovery**

`scheduleNextAlarm` chooses the earliest non-null pause-visible deadline, `expiresAt`, or tombstone deletion deadline. `alarm()` reloads storage, performs all deadlines due at `Date.now()`, saves or deletes state, reschedules, and broadcasts if live room visibility changed.

Run:

```bash
npm test -w @ridemybus/room-worker
npm run typecheck
```

Expected: all Worker tests pass, including eviction with live hibernating WebSockets and storage reconstruction.

- [ ] **Step 6: Commit real-time room authority**

```bash
git add apps/room-worker/src apps/room-worker/test
git commit -m "feat: synchronize durable rooms over websockets"
```

### Task 10: Refactor phase screens behind safe view/action contracts

**Files:**
- Create: `apps/web/src/game-ui/types.ts`
- Create: `apps/web/src/game-ui/localProjection.ts`
- Create: `apps/web/src/game-ui/localProjection.test.ts`
- Create: `apps/web/src/local/LocalGameApp.tsx`
- Modify: `apps/web/src/App.tsx`
- Modify: `apps/web/src/screens/GameScreen.tsx`
- Modify: `apps/web/src/screens/PyramidScreen.tsx`
- Modify: `apps/web/src/screens/BusScreen.tsx`
- Modify: `apps/web/src/screens/GameOverScreen.tsx`
- Modify: `apps/web/src/components/CardTable/CardTable.tsx`
- Modify: `apps/web/package.json`

**Interfaces:**
- Consumes: local `GameState`, protocol game-view types, and existing visual components.
- Produces: `GameUiActions`, `projectLocalGame(state): GameView`, and phase screens that receive safe views plus explicit callbacks instead of full authoritative state.

- [ ] **Step 1: Write a local projection privacy/shape test**

Create `localProjection.test.ts`:

```ts
it('projects the local playing phase into four card slots', () => {
  const view = projectLocalGame(playingState);
  expect(view.phase).toBe('playing');
  if (view.phase !== 'playing') throw new Error('expected playing');
  expect(view.cards).toHaveLength(4);
  expect(view.cards.filter(Boolean)).toHaveLength(playingState.revealed.length);
  expect(JSON.stringify(view)).not.toContain('dealCursor');
});

it('projects pyramid hands and bus results without the deck', () => {
  expect(projectLocalGame(pyramidState).phase).toBe('pyramid');
  expect(JSON.stringify(projectLocalGame(busState))).not.toContain('"deck"');
});
```

- [ ] **Step 2: Run the projection test and verify failure**

Run:

```bash
npm test -w @ridemybus/web -- --run src/game-ui/localProjection.test.ts
```

Expected: FAIL because the projection and UI contracts do not exist.

- [ ] **Step 3: Define explicit presentation actions and local projection**

Write `game-ui/types.ts`:

```ts
import type { Guess } from '@ridemybus/game-core';
import type { GameView } from '@ridemybus/protocol';

export interface GameUiActions {
  beginTurn?(): void;
  guess?(guess: Guess): void;
  advanceStage?(): void;
  flipPyramid?(pyramidCardId: string): void;
  layDown?(pyramidCardId: string, playerId: string, cardId: string, targetId: string): void;
  nextPyramid?(pyramidCardId: string): void;
  flipBus?(busIndex: number): void;
  nextBus?(busIndex: number): void;
  playAgain?(): void;
  returnLobby?(): void;
  endRound?(): void;
}

export interface GameUiProps {
  view: GameView;
  actions: GameUiActions;
  controllablePlayerIds: readonly string[];
  utilityAction?: { label: 'End game' | 'End round' | 'Leave room'; onActivate(): void };
  onOpenRules(): void;
}
```

`projectLocalGame` exhaustively maps local phases to protocol `GameView` and validates with `GameViewSchema.parse`. Local mode always projects its own cards because there is one shared device.

Add `"@ridemybus/protocol": "*"` to the web workspace dependencies and regenerate the root lockfile.

- [ ] **Step 4: Refactor screens without changing visuals**

Move the current orchestration body into `LocalGameApp.tsx`. It owns `useReducer(browserGameReducer, initialState)`, creates callback functions that dispatch existing game actions, and passes `projectLocalGame(state)` to phase screens. Keep `RosterScreen` local-only.

Replace screen `state`/`dispatch` props with `view`/`actions`. Use optional callbacks to determine whether controls render or are disabled. Update `CardTable` to accept four `(Card | null)` slots plus `revealedCount` so the same component can render private cards or spectator backs. Preserve all existing class names, labels, animations, rules sheet, and quit confirmations.

```tsx
const view = projectLocalGame(state);
const actions: GameUiActions = {
  beginTurn: () => dispatch({ type: 'BEGIN_TURN' }),
  guess: guess => dispatch({ type: 'GUESS', guess }),
  advanceStage: () => dispatch({ type: 'ADVANCE_STAGE' }),
  flipPyramid: () => dispatch({ type: 'FLIP_PYRAMID' }),
  layDown: (_pyramidCardId, playerId, cardId, targetId) => dispatch({
    type: 'LAY_DOWN', playerId, cardId, targetId,
  }),
  nextPyramid: () => dispatch({ type: 'NEXT_PYRAMID' }),
  flipBus: () => dispatch({ type: 'FLIP_BUS' }),
  nextBus: () => dispatch({ type: 'NEXT_BUS' }),
  playAgain: () => dispatch({ type: 'PLAY_AGAIN' }),
  returnLobby: () => dispatch({ type: 'RESET' }),
  endRound: () => dispatch({ type: 'RESET' }),
};
```

Pass every local player ID as `controllablePlayerIds` and `{ label: 'End game', onActivate: actions.endRound! }` as the utility action. `PyramidScreen` attaches card-tap handlers only to hands in that list. Online mode later passes only `view.selfSeatId`, preventing a phone from offering controls on another player’s public hand.

- [ ] **Step 5: Verify local behavior and build**

Run:

```bash
npm test -w @ridemybus/web
npm test -w @ridemybus/game-core
npm run build
```

Expected: all tests pass; local play still reaches all phases; no phase screen imports `GameState` or `GameAction`.

- [ ] **Step 6: Commit the safe presentation boundary**

```bash
git add apps/web packages/protocol package-lock.json
git commit -m "refactor: render game phases from safe views"
```

### Task 11: Add the mode shell, typed HTTP client, and reconnect-token storage

**Files:**
- Create: `apps/web/src/screens/HomeScreen.tsx`
- Create: `apps/web/src/screens/HomeScreen.module.css`
- Create: `apps/web/src/online/api.ts`
- Create: `apps/web/src/online/api.test.ts`
- Create: `apps/web/src/online/sessionStore.ts`
- Create: `apps/web/src/online/sessionStore.test.ts`
- Create: `apps/web/src/online/OnlineApp.tsx`
- Create: `apps/web/src/App.test.tsx`
- Modify: `apps/web/src/App.tsx`
- Modify: `apps/web/package.json`

**Interfaces:**
- Consumes: protocol HTTP schemas, `LocalGameApp`, the `/Ridemybus/` query string, `fetch`, and browser local storage.
- Produces: home/local/online mode routing, `createRoom`, `joinRoom`, `requestSocketTicket`, `saveSession`, `loadSession`, and `removeSession`.

- [ ] **Step 1: Add React/browser test support and write failing shell/storage tests**

Add `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`, and `jsdom` as web dev dependencies. Add a web Vitest setup file importing `@testing-library/jest-dom/vitest`.

Test:

```tsx
it('opens local mode from the home screen', async () => {
  render(<App />);
  await userEvent.click(screen.getByRole('button', { name: /play locally/i }));
  expect(screen.getByText(/who's playing tonight/i)).toBeInTheDocument();
});

it('stores only the reconnect token for a normalized room code', () => {
  saveSession({ roomCode: 'abc234', seatId: 'seat-1', reconnectToken: 'secret' });
  expect(loadSession('ABC234')).toEqual({
    roomCode: 'ABC234', seatId: 'seat-1', reconnectToken: 'secret',
  });
  expect(location.href).not.toContain('secret');
});
```

- [ ] **Step 2: Run focused tests and verify missing components/functions**

Run:

```bash
npm test -w @ridemybus/web -- --run src/online/sessionStore.test.ts src/App.test.tsx
```

Expected: FAIL because the shell and storage functions are missing.

- [ ] **Step 3: Implement the mode shell and home screen**

`App.tsx` starts in online reconnect mode when `new URLSearchParams(location.search).get('room')` exists; otherwise it renders `HomeScreen`. Home actions are **Play online**, **Join with code**, **Play locally**, and **House rules**. Local mode renders `LocalGameApp` and can return to home only after its existing end-game confirmation.

Use existing design tokens, `env(safe-area-inset-*)`, and portrait spacing. Do not introduce new colors or remote font requests.

```tsx
type AppMode =
  | { kind: 'home' }
  | { kind: 'local' }
  | { kind: 'online'; route: OnlineRoute };

function initialMode(): AppMode {
  const roomCode = new URLSearchParams(location.search).get('room');
  return roomCode
    ? { kind: 'online', route: { kind: 'room', roomCode: roomCode.toUpperCase() } }
    : { kind: 'home' };
}

export function App() {
  const [mode, setMode] = useState<AppMode>(initialMode);
  if (mode.kind === 'local') return <LocalGameApp onExit={() => setMode({ kind: 'home' })} />;
  if (mode.kind === 'online') return <OnlineApp initialRoute={mode.route} onExit={() => setMode({ kind: 'home' })} />;
  return <HomeScreen onLocal={() => setMode({ kind: 'local' })} onOnline={route => setMode({ kind: 'online', route })} />;
}
```

- [ ] **Step 4: Implement schema-validated HTTP and token storage**

Each API call sends `protocolVersion: 1`, `content-type: application/json`, and parses successful and error bodies with protocol schemas. Reconnect authorization is an HTTP `Authorization: Bearer` header. Define:

```ts
export interface OnlineApi {
  createRoom(displayName: string): Promise<CreateRoomResponse>;
  joinRoom(roomCode: string, displayName: string): Promise<JoinRoomResponse>;
  requestSocketTicket(roomCode: string, reconnectToken: string): Promise<SocketTicketResponse>;
}
```

Read the endpoint from `import.meta.env.VITE_ROOM_API_URL`; fail with `SERVER_UNAVAILABLE` when absent or unreachable. `sessionStore` uses key `ride-the-bus:room:<CODE>` and never writes a token into history, query parameters, analytics, or console output.

- [ ] **Step 5: Verify API failures and commit**

Mock `fetch` to assert successful schema parsing, `CLIENT_UPDATE_REQUIRED`, invalid response rejection, and no-store request behavior. Run all web tests and the production build.

```bash
npm test -w @ridemybus/web
npm run build
git add apps/web package-lock.json
git commit -m "feat: add local and online entry shell"
```

### Task 12: Build the validated WebSocket client and reconnect controller

**Files:**
- Create: `apps/web/src/online/RoomSocket.ts`
- Create: `apps/web/src/online/RoomSocket.test.ts`
- Create: `apps/web/src/online/useOnlineRoom.ts`
- Create: `apps/web/src/online/useOnlineRoom.test.tsx`
- Modify: `apps/web/src/online/OnlineApp.tsx`

**Interfaces:**
- Consumes: `OnlineApi.requestSocketTicket`, `ServerMessageSchema`, `CommandEnvelope`, saved session, browser WebSocket, online events, and visibility events.
- Produces: `RoomSocket.connect`, `RoomSocket.send`, `RoomSocket.close`, and `useOnlineRoom(): { status, view, error, command, retry }`.

- [ ] **Step 1: Write transport validation and backoff tests with a fake WebSocket**

Assert that a connection requests a fresh ticket before every socket, accepts only validated messages, and uses delays `[0, 500, 1_000, 2_000, 5_000, 5_000]`. Assert that an `online` or visible-document event cancels the current delay and retries immediately. Assert that `close()` prevents future retries.

```ts
it('never sends a reusable token in the socket URL', async () => {
  const socket = new RoomSocket(api, {
    WebSocketImpl: FakeWebSocket,
    setTimeoutImpl: fakeSetTimeout,
    clearTimeoutImpl: fakeClearTimeout,
    windowImpl: fakeWindow,
    documentImpl: fakeDocument,
  });
  await socket.connect(session, callbacks);
  expect(FakeWebSocket.lastUrl).toContain('ticket=one-use-ticket');
  expect(FakeWebSocket.lastUrl).not.toContain(session.reconnectToken);
});
```

- [ ] **Step 2: Run the transport tests and verify failure**

Run:

```bash
npm test -w @ridemybus/web -- --run src/online/RoomSocket.test.ts src/online/useOnlineRoom.test.tsx
```

Expected: FAIL because the transport and hook do not exist.

- [ ] **Step 3: Implement one stateful transport with injectable browser dependencies**

Define `RoomSocketEnvironment` with the five exact fields used in the test: `WebSocketImpl`, `setTimeoutImpl`, `clearTimeoutImpl`, `windowImpl`, and `documentImpl`. The constructor is `new RoomSocket(api: OnlineApi, environment: RoomSocketEnvironment)`. On open, set status `connected`; on close, retain the last snapshot, set status `reconnecting`, and schedule the next ticket request. Parse every incoming frame with `ServerMessageSchema.safeParse`; invalid frames set `INVALID_MESSAGE` and close with code `1002`.

`send` requires a connected socket and serializes one `CommandEnvelope`. It never updates `RoomView` optimistically.

```ts
const RETRY_DELAYS_MS = [0, 500, 1_000, 2_000, 5_000] as const;

function retryDelay(attempt: number): number {
  return RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)];
}

function parseFrame(data: string): ServerMessage {
  const parsed = ServerMessageSchema.safeParse(JSON.parse(data));
  if (!parsed.success) throw new RoomSocketError('INVALID_MESSAGE');
  return parsed.data;
}

send(command: CommandEnvelope): void {
  if (this.socket?.readyState !== this.environment.WebSocketImpl.OPEN) {
    throw new RoomSocketError('SERVER_UNAVAILABLE');
  }
  this.socket.send(JSON.stringify(CommandEnvelopeSchema.parse(command)));
}
```

- [ ] **Step 4: Implement the React hook and stable command IDs**

`useOnlineRoom` owns one `RoomSocket` per saved session. Store the latest `RoomView`, connection status, last public error, and pending command IDs. Generate IDs with `crypto.randomUUID()`, use the view revision, and expose:

```ts
command(action: CommandAction): void
```

On `ack`, clear that command ID. On an `error` carrying a snapshot, replace the view and clear the matching pending ID. On unmount or session change, close the old transport.

- [ ] **Step 5: Verify reconnect behavior and commit**

Use fake timers to close/reopen the transport and prove the hook preserves the last snapshot, requests a new ticket, and accepts the server’s newer revision.

```bash
npm test -w @ridemybus/web -- --run src/online
npm run typecheck
git add apps/web/src/online
git commit -m "feat: reconnect online room sockets"
```

### Task 13: Implement create, join, deep-link, and lobby screens

**Files:**
- Create: `apps/web/src/screens/CreateRoomScreen.tsx`
- Create: `apps/web/src/screens/JoinRoomScreen.tsx`
- Create: `apps/web/src/screens/LobbyScreen.tsx`
- Create: `apps/web/src/screens/OnlineSetup.module.css`
- Create: `apps/web/src/screens/LobbyScreen.module.css`
- Create: `apps/web/src/screens/onlineLobby.test.tsx`
- Modify: `apps/web/src/online/OnlineApp.tsx`
- Modify: `apps/web/src/App.tsx`

**Interfaces:**
- Consumes: `OnlineApi`, `sessionStore`, `useOnlineRoom`, `RoomView`, native share API, clipboard API, and online query parameters.
- Produces: room creation, manual code join, invite-link join, same-device reconnect, and host/guest lobby actions.

- [ ] **Step 1: Write user-flow tests**

Cover these flows:

```tsx
it('creates a room, stores the returned token, and shows the lobby code', async () => {
  render(<OnlineApp api={fakeApi} initialRoute={{ kind: 'create' }} />);
  await userEvent.type(screen.getByLabelText(/display name/i), 'Alice');
  await userEvent.click(screen.getByRole('button', { name: /create room/i }));
  expect(screen.getByText('ABC234')).toBeInTheDocument();
  expect(loadSession('ABC234')?.reconnectToken).toBe('host-secret');
});

it('uses an existing deep-link session before asking for a name', async () => {
  saveSession(existingSession);
  render(<OnlineApp api={fakeApi} initialRoute={{ kind: 'room', roomCode: 'ABC234' }} />);
  expect(await screen.findByText(/connecting to abc234/i)).toBeInTheDocument();
  expect(screen.queryByLabelText(/display name/i)).not.toBeInTheDocument();
});

it('shows host controls only when allowed by the snapshot', () => {
  render(<LobbyScreen view={guestView} command={command} />);
  expect(screen.queryByRole('button', { name: /start game/i })).not.toBeInTheDocument();
});
```

- [ ] **Step 2: Run the lobby tests and verify missing screens**

Run:

```bash
npm test -w @ridemybus/web -- --run src/screens/onlineLobby.test.tsx
```

Expected: FAIL because setup and lobby screens are absent.

- [ ] **Step 3: Implement create/join/deep-link setup**

Normalize room codes to uppercase and the approved alphabet before submission. Disable submission until display name and code schemas pass. On successful create/join, save the session before starting `useOnlineRoom`; replace browser history with `?room=<CODE>` and no credential. If a deep-link room has no saved session, show the join-name form with the code fixed.

```ts
async function completeJoin(response: JoinRoomResponse): Promise<void> {
  const session = {
    roomCode: response.roomCode,
    seatId: response.seatId,
    reconnectToken: response.reconnectToken,
  };
  saveSession(session);
  history.replaceState(null, '', `${import.meta.env.BASE_URL}?room=${response.roomCode}`);
  onSession(session, response.view);
}

async function submitJoin(roomCode: string, displayName: string): Promise<void> {
  const code = RoomCodeSchema.parse(roomCode.toUpperCase());
  const name = DisplayNameSchema.parse(displayName);
  await completeJoin(await api.joinRoom(code, name));
}
```

- [ ] **Step 4: Implement the lobby and host actions**

Display room code, connected state, player names, and host badge. Share `https://strikeadeal.github.io/Ridemybus/?room=<CODE>` with `navigator.share`; use clipboard copy when share is unavailable or cancelled. Render remove/start controls only when listed in `allowedActions`. Start remains disabled until 2–6 seats are connected. A player can edit only their own name.

```tsx
const allowed = new Set(view.allowedActions);
const allConnected = view.seats.every(seat => seat.connected);

return (
  <section aria-labelledby="lobby-title">
    <h1 id="lobby-title">Room {view.roomCode}</h1>
    <ul>{view.seats.map(seat => <li key={seat.id}>{seat.name}{seat.id === view.hostSeatId ? ' — Host' : ''}</li>)}</ul>
    {allowed.has('start_game') && (
      <button disabled={!allConnected || view.seats.length < 2} onClick={() => command({ type: 'start_game' })}>
        Start game
      </button>
    )}
  </section>
);
```

- [ ] **Step 5: Verify accessibility, safe-area layout, and commit**

Test keyboard labels, error announcements with `aria-live`, share fallback, duplicate-name error, full/locked room errors, and a six-player lobby. Run web tests and build.

```bash
npm test -w @ridemybus/web
npm run build
git add apps/web/src
git commit -m "feat: add online room setup and lobby"
```

### Task 14: Connect personalized online views to every game phase

**Files:**
- Create: `apps/web/src/online/OnlineGame.tsx`
- Create: `apps/web/src/online/OnlineGame.test.tsx`
- Modify: `apps/web/src/online/OnlineApp.tsx`
- Modify: `apps/web/src/screens/GameScreen.tsx`
- Modify: `apps/web/src/screens/PyramidScreen.tsx`
- Modify: `apps/web/src/screens/BusScreen.tsx`
- Modify: `apps/web/src/screens/GameOverScreen.tsx`

**Interfaces:**
- Consumes: `RoomView.game`, `allowedActions`, and `useOnlineRoom.command`.
- Produces: exact protocol commands for every visible online action and read-only spectator variants for every phase.

- [ ] **Step 1: Write Phase One owner/spectator tests**

```tsx
it('lets only the active owner guess and does not render a secret card for a spectator', async () => {
  const { rerender } = render(<OnlineGame view={spectatorPlayingView} command={command} />);
  expect(screen.queryByRole('button', { name: 'Red' })).not.toBeInTheDocument();
  expect(document.body.textContent).not.toContain('Ace of Spades');

  rerender(<OnlineGame view={ownerPlayingView} command={command} />);
  await userEvent.click(screen.getByRole('button', { name: 'Red' }));
  expect(command).toHaveBeenCalledWith({ type: 'guess', guess: 'red' });
});
```

Test `begin_turn`, `advance_stage`, face-down spectator slots, and correct/drink outcome visibility.

- [ ] **Step 2: Write pyramid, bus, and completion permission tests**

Assert the host sends `flip_pyramid`, `next_pyramid`, `flip_bus`, and `next_bus` with current IDs/indexes. Assert an eligible guest sends `lay_down` with current pyramid ID, own card ID, and another seat ID. Assert a non-host has no shared progression buttons. Assert only the host sees play-again/return-lobby controls. Assert **Leave room** closes a guest transport and returns Home without sending a domain command or deleting the saved reconnect session.

```tsx
it('submits only the current player’s matching card', async () => {
  render(<OnlineGame view={guestPyramidView} command={command} />);
  await userEvent.click(screen.getByRole('button', { name: /play my seven of hearts/i }));
  await userEvent.click(screen.getByRole('button', { name: /bob drinks/i }));
  expect(command).toHaveBeenCalledWith({
    type: 'lay_down',
    pyramidCardId: currentPyramidCardId,
    cardId: guestCardId,
    targetId: bobId,
  });
  expect(screen.queryByRole('button', { name: /play alice’s card/i })).not.toBeInTheDocument();
});
```

- [ ] **Step 3: Run online game tests and verify missing orchestration**

Run:

```bash
npm test -w @ridemybus/web -- --run src/online/OnlineGame.test.tsx
```

Expected: FAIL because `OnlineGame` is missing.

- [ ] **Step 4: Map each permitted callback to one command**

Use one phase switch. Build `GameUiActions` only for strings present in `view.allowedActions`; omit all other callbacks. Pass `view.game` into the already-refactored phase screens. Replace local “Pass the phone to” copy in online handoff with “Waiting for <name>” for spectators and “Start my turn” for the active player, without changing local copy.

When a pending action has not been acknowledged, disable only that exact action to prevent double taps. Do not hide newer server snapshots while an acknowledgement is pending.

```ts
const allowed = new Set(view.allowedActions);
const actions: GameUiActions = {
  beginTurn: allowed.has('begin_turn') ? () => command({ type: 'begin_turn' }) : undefined,
  guess: allowed.has('guess') ? guess => command({ type: 'guess', guess }) : undefined,
  advanceStage: allowed.has('advance_stage') ? () => command({ type: 'advance_stage' }) : undefined,
  flipPyramid: allowed.has('flip_pyramid')
    ? pyramidCardId => command({ type: 'flip_pyramid', pyramidCardId }) : undefined,
  layDown: allowed.has('lay_down')
    ? (pyramidCardId, playerId, cardId, targetId) => {
        if (playerId !== view.selfSeatId) return;
        command({ type: 'lay_down', pyramidCardId, cardId, targetId });
      }
    : undefined,
  nextPyramid: allowed.has('next_pyramid')
    ? pyramidCardId => command({ type: 'next_pyramid', pyramidCardId }) : undefined,
  flipBus: allowed.has('flip_bus') ? busIndex => command({ type: 'flip_bus', busIndex }) : undefined,
  nextBus: allowed.has('next_bus') ? busIndex => command({ type: 'next_bus', busIndex }) : undefined,
  playAgain: allowed.has('play_again') ? () => command({ type: 'play_again' }) : undefined,
  returnLobby: allowed.has('return_lobby') ? () => command({ type: 'return_lobby' }) : undefined,
  endRound: allowed.has('end_round') ? () => command({ type: 'end_round' }) : undefined,
};
```

Pass `controllablePlayerIds={allowed.has('lay_down') ? [view.selfSeatId] : []}`. The host’s utility action is **End round** when `end_round` is allowed and sends that command. Every other online seat receives a **Leave room** utility action that closes its `RoomSocket`, removes the room query from history, and returns Home while retaining `sessionStore` for later same-device reconnection.

- [ ] **Step 5: Verify complete online routing and commit**

Test an ordered sequence of snapshots from lobby through game over, verify the correct phase component replaces the previous one, and verify no authoritative fields enter React props.

```bash
npm test -w @ridemybus/web
npm run typecheck
npm run build
git add apps/web/src
git commit -m "feat: play every game phase from separate phones"
```

### Task 15: Finish pause, fatal-error, safe-update, security, and telemetry behavior

**Files:**
- Create: `apps/web/src/screens/ConnectionOverlay.tsx`
- Create: `apps/web/src/screens/ConnectionOverlay.module.css`
- Create: `apps/web/src/screens/RoomErrorScreen.tsx`
- Create: `apps/web/src/screens/connectionStates.test.tsx`
- Create: `apps/web/src/pwaUpdates.ts`
- Modify: `apps/web/src/online/OnlineApp.tsx`
- Modify: `apps/web/src/online/RoomSocket.ts`
- Modify: `apps/web/vite.config.ts`
- Modify: `apps/web/index.html`
- Modify: `apps/room-worker/src/http.ts`
- Modify: `apps/room-worker/src/index.ts`
- Create: `apps/room-worker/src/telemetry.ts`
- Create: `apps/room-worker/test/security.test.ts`

**Interfaces:**
- Consumes: connection status, `RoomView.pause`, public error codes, PWA update registration, request origin/source, and structured Worker events.
- Produces: compact grace status, full blocked/reconnecting/expired/update-required states, deferred PWA activation, strict headers/origins/payload limits, bounded request throttling, and secret-free metrics.

- [ ] **Step 1: Write visible connection/error tests**

Assert grace mode shows a compact “Connection interrupted” status while gameplay controls are disabled; blocked mode names offline players in a modal and offers host-only **End round**; local socket loss shows “Reconnecting…” over the last view; reconnect removes the overlay. Assert `ROOM_EXPIRED` and `CLIENT_UPDATE_REQUIRED` render dedicated screens and do not expose a retry loop that can never succeed.

```tsx
it('moves from grace status to a named blocked overlay', () => {
  const { rerender } = render(<ConnectionOverlay view={graceView} connectionStatus="connected" />);
  expect(screen.getByRole('status')).toHaveTextContent('Connection interrupted');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

  rerender(<ConnectionOverlay view={blockedView} connectionStatus="connected" />);
  expect(screen.getByRole('dialog')).toHaveTextContent('Bob is offline');
});

it('renders an expired room as a terminal state', () => {
  render(<RoomErrorScreen code="ROOM_EXPIRED" onHome={onHome} onUpdate={onUpdate} />);
  expect(screen.getByRole('heading')).toHaveTextContent('Room expired');
  expect(screen.queryByRole('button', { name: /retry/i })).not.toBeInTheDocument();
});
```

- [ ] **Step 2: Write Worker security tests**

Send a body larger than 16 KiB, unsupported origin, missing content type, invalid bearer format, repeated join attempts, and an invalid WebSocket origin. Assert 413, 403, 415, 401, 429, and 403 respectively. Spy on structured logs and assert serialized entries do not contain reconnect tokens, tickets, `deck`, or Phase One card IDs.

```ts
it.each([
  ['oversized body', oversizedCreateRequest, 413],
  ['unsupported origin', unsupportedOriginRequest, 403],
  ['wrong content type', textCreateRequest, 415],
  ['invalid bearer token', invalidBearerRequest, 401],
] as const)('rejects %s', async (_label, request, status) => {
  expect((await SELF.fetch(request)).status).toBe(status);
});

it('logs metadata without secret payloads', async () => {
  await submitKnownCommand();
  const output = JSON.stringify(capturedTelemetry);
  expect(output).not.toContain(reconnectToken);
  expect(output).not.toContain(socketTicket);
  expect(output).not.toContain('"deck"');
});
```

- [ ] **Step 3: Run focused tests and verify failure**

Run:

```bash
npm test -w @ridemybus/web -- --run src/screens/connectionStates.test.tsx
npm test -w @ridemybus/room-worker -- --run test/security.test.ts
```

Expected: FAIL because the overlays, bounds, throttle, and telemetry sanitizer are missing.

- [ ] **Step 4: Implement connection and fatal-error presentation**

Render connection UI above the current game without discarding it. Pause overlays are non-dismissible and trap no gameplay focus behind them. `ROOM_EXPIRED` clears the saved session and offers Home; `CLIENT_UPDATE_REQUIRED` calls the waiting update function from `pwaUpdates.ts` and reloads after activation; invalid credentials clear the saved seat and return to the join-name screen.

```tsx
export function ConnectionOverlay({ view, connectionStatus, onEndRound }: ConnectionOverlayProps) {
  if (connectionStatus === 'reconnecting') {
    return <div className={styles.blocking} role="dialog" aria-modal="true">Reconnecting…</div>;
  }
  if (!view.pause.active) return null;
  if (view.pause.mode === 'grace') {
    return <p className={styles.compact} role="status">Connection interrupted</p>;
  }
  const names = view.seats
    .filter(seat => view.pause.offlineSeatIds.includes(seat.id))
    .map(seat => seat.name)
    .join(', ');
  return (
    <div className={styles.blocking} role="dialog" aria-modal="true">
      <p>{names} {view.pause.offlineSeatIds.length === 1 ? 'is' : 'are'} offline</p>
      {onEndRound && <button onClick={onEndRound}>End round</button>}
    </div>
  );
}
```

- [ ] **Step 5: Defer service-worker activation to safe states**

Change Vite PWA registration from automatic activation to prompt mode and set `injectRegister: false` so only `pwaUpdates.ts` registers it. Add `vite-plugin-pwa/client` to the web TypeScript `types` list. In `pwaUpdates.ts`, call `registerSW` from `virtual:pwa-register`, retain its returned `updateSW` function, and expose `acceptWaitingUpdate()` as `updateSW(true)`. Track `onNeedRefresh` in `App`; expose “Update ready” only at home, lobby, or game over. Set Workbox `skipWaiting: false`; `clientsClaim` takes effect only after the user accepts and the waiting worker activates.

Add this production CSP to `index.html`. Vite replaces `%VITE_ROOM_CONNECT_ORIGINS%` from a required development/CI environment value containing the exact HTTPS and WSS Worker origins:

```html
<meta http-equiv="Content-Security-Policy"
  content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self' %VITE_ROOM_CONNECT_ORIGINS%; object-src 'none'; base-uri 'self'; frame-ancestors 'none'">
```

Load both room environment values in `vite.config.ts`. In production mode, throw a build error when either value is absent; in development/test mode, default the API to `http://127.0.0.1:8787` and connect origins to `http://127.0.0.1:8787 ws://127.0.0.1:8787`. This prevents a successfully deployed PWA with a nonfunctional endpoint.

- [ ] **Step 6: Add bounded abuse controls and safe telemetry**

Reject JSON bodies over 16 KiB before parsing. Apply a per-isolate token bucket keyed by route plus truncated client address: 20 create requests/minute, 60 joins/minute, and 120 ticket requests/minute, with a small documented burst of five. This is basic private-beta protection, not durable global rate limiting.

Emit structured events containing timestamp, event name, room-code hash prefix, revision, latency, action/error code, seat count, and connection count. Never pass raw request/command objects to logging functions. Add `server-timing` for accepted HTTP requests and measure command-to-broadcast duration.

```ts
export interface TelemetryEvent {
  event: 'room_created' | 'room_joined' | 'command_accepted' | 'command_rejected' | 'socket_opened' | 'socket_closed' | 'room_expired' | 'worker_error';
  roomHash?: string;
  revision?: number;
  latencyMs?: number;
  code?: RoomErrorCode;
  seatCount?: number;
  connectionCount?: number;
}

export function emitTelemetry(event: TelemetryEvent): void {
  console.log(JSON.stringify({ timestamp: new Date().toISOString(), ...event }));
}
```

- [ ] **Step 7: Run security/regression suites and commit**

```bash
npm test
npm run typecheck
VITE_ROOM_API_URL=https://rooms.example.invalid VITE_ROOM_CONNECT_ORIGINS="https://rooms.example.invalid wss://rooms.example.invalid" npm run build
git add apps/web apps/room-worker
git commit -m "feat: harden multiplayer recovery and updates"
```

### Task 16: Add full multi-client browser and private-beta load acceptance

**Files:**
- Create: `apps/web/playwright.config.ts`
- Create: `apps/web/e2e/multiplayer.spec.ts`
- Create: `apps/room-worker/test/full-round.test.ts`
- Create: `apps/room-worker/test/load.test.ts`
- Modify: `apps/web/package.json`
- Modify: `package-lock.json`

**Interfaces:**
- Consumes: local Worker dev server, Vite preview server, Playwright browser contexts, fixed game dependencies in Worker tests, and the public protocol.
- Produces: deterministic full-round integration coverage, two-device browser acceptance, reconnect acceptance, and a 20-room/120-socket private-beta capacity check.

- [ ] **Step 1: Write a deterministic Worker full-round test**

Connect six sockets, start with a fixed deck, and drive every Phase One guess, all pyramid cards, and all bus cards. After every accepted command, collect all six snapshots and assert equal revisions. Scan every Phase One spectator message for owner card IDs. Assert final `dealCursor === 49`, one bus rider, and `gameOver` on every socket.

```ts
it('completes one authoritative six-seat round', async () => {
  const harness = await SixSeatRoomHarness.create({ deck: buildDeck() });
  await harness.start();
  await harness.completeSequentialPhaseOne();
  await harness.completePyramid();
  await harness.completeBus();

  expect(harness.latestViews.map(view => view.revision).every(
    revision => revision === harness.latestViews[0].revision,
  )).toBe(true);
  expect(harness.authoritativeState.game?.dealCursor).toBe(49);
  expect(harness.latestViews.every(view => view.game?.phase === 'gameOver')).toBe(true);
  harness.expectNoPhaseOneLeaks();
});
```

Define `SixSeatRoomHarness` in the same test file with fixed seat IDs, fixed Worker game dependencies, socket send/receive queues, phase-driving methods, and `expectNoPhaseOneLeaks`; do not expose it from production source.

- [ ] **Step 2: Add Playwright with two independent iPhone contexts**

Add `"@playwright/test": "^1.55.0"` to web dev dependencies and `"test:e2e": "playwright test"` to scripts. Configure `webServer` entries for `npm run dev -w @ridemybus/room-worker` and `npm run dev -w @ridemybus/web -- --host 127.0.0.1`. Start the Worker at `http://127.0.0.1:8787`; start Vite with `VITE_ROOM_API_URL=http://127.0.0.1:8787` and `VITE_ROOM_CONNECT_ORIGINS="http://127.0.0.1:8787 ws://127.0.0.1:8787"`. Then use the Playwright iPhone device descriptor for two isolated contexts. The test creates Alice’s room, joins Bob through the copied invite code, starts, verifies Bob cannot see Alice’s card text, performs sequential turns, disconnects Bob’s context, observes Alice’s pause, reconnects Bob, and verifies both revisions/screens match.

```ts
test('two iPhones pause and reconnect without leaking cards', async ({ browser }) => {
  const aliceContext = await browser.newContext({ ...devices['iPhone 15'] });
  const bobContext = await browser.newContext({ ...devices['iPhone 15'] });
  const alice = await aliceContext.newPage();
  const bob = await bobContext.newPage();

  await alice.goto('/Ridemybus/');
  await alice.getByRole('button', { name: 'Play online' }).click();
  await alice.getByLabel('Display name').fill('Alice');
  await alice.getByRole('button', { name: 'Create room' }).click();
  const roomCode = await alice.getByTestId('room-code').textContent();
  if (!roomCode) throw new Error('room code missing');

  await bob.goto(`/Ridemybus/?room=${roomCode}`);
  await bob.getByLabel('Display name').fill('Bob');
  await bob.getByRole('button', { name: 'Join room' }).click();
  await expect(alice.getByText('Bob')).toBeVisible();
});
```

Use role/label locators only; do not select CSS module class names.

- [ ] **Step 3: Run the browser test and fix only deterministic testability seams**

Run:

```bash
npm install --package-lock-only
npx playwright install webkit
npm run test:e2e -w @ridemybus/web
```

Expected: the two-context test passes in WebKit emulation. If a deterministic deck hook is needed, expose it only through the local Worker test environment and reject it in production.

- [ ] **Step 4: Add a private-beta concurrency test**

Create 20 isolated room objects with six sockets each. Submit one command per room concurrently, assert all 20 complete within one second on the local Workers test runtime, assert no cross-room messages, and assert every room revision increments independently. Record actual duration in test output without making network-geography claims from the local result.

```ts
it('isolates 20 rooms and 120 sockets', async () => {
  const rooms = await Promise.all(Array.from({ length: 20 }, () => SixSeatRoomHarness.create()));
  const startedAt = performance.now();
  await Promise.all(rooms.map(room => room.start()));
  const durationMs = performance.now() - startedAt;
  expect(durationMs).toBeLessThan(1_000);
  expect(new Set(rooms.flatMap(room => room.receivedRoomCodes)).size).toBe(20);
  expect(rooms.every(room => room.latestViews.every(
    view => view.revision === room.initialRevision + 1,
  ))).toBe(true);
});
```

- [ ] **Step 5: Run the complete automated suite and commit**

```bash
npm test
npm run typecheck
VITE_ROOM_API_URL=https://rooms.example.invalid VITE_ROOM_CONNECT_ORIGINS="https://rooms.example.invalid wss://rooms.example.invalid" npm run build
npm run test:e2e -w @ridemybus/web
git add apps/web apps/room-worker package-lock.json
git commit -m "test: cover complete remote multiplayer rounds"
```

### Task 17: Add CI, deployment, documentation, and physical-iPhone release checks

**Files:**
- Create: `.github/workflows/ci.yml`
- Modify: `.github/workflows/deploy.yml`
- Modify: `README.md`
- Create: `docs/multiplayer-operations.md`
- Create: `docs/multiplayer-acceptance.md`
- Modify: `.gitignore`

**Interfaces:**
- Consumes: all workspace scripts, GitHub Pages, Cloudflare API token/account secrets, Worker URL, protocol version, and physical iPhones.
- Produces: reproducible verification, Worker-before-web deployment, operator runbook, privacy-safe troubleshooting, and a signed manual acceptance checklist.

- [ ] **Step 1: Create CI that exercises every automated gate**

On pull requests and branch pushes, use Node 20 with npm cache and run:

```yaml
- run: npm ci
- run: npm run typecheck
- run: npm test
- run: npm run build
- run: npx playwright install --with-deps webkit
- run: npm run test:e2e -w @ridemybus/web
```

Upload Playwright traces only on failure. Do not upload Worker storage snapshots or browser local-storage state.

- [ ] **Step 2: Deploy the Worker before the Pages client**

Add a `deploy-worker` job using `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, running `npm run deploy -w @ridemybus/room-worker`. Make the Pages build depend on that job. Supply `VITE_ROOM_API_URL` and `VITE_ROOM_CONNECT_ORIGINS` from repository/environment variables during the web build. Change the uploaded Pages path to `apps/web/dist` and retain current Pages permissions/concurrency.

The Worker deployment command is:

```json
"deploy": "wrangler deploy"
```

Do not place Cloudflare secrets in `wrangler.jsonc`, the PWA bundle, logs, or repository variables visible to client code.

- [ ] **Step 3: Update product and operator documentation**

Update `README.md` to document **Play online**, **Play locally**, 2–6 players, iPhone support, separate-call expectation, reconnect behavior, and local development commands. Remove the claim that the whole product works offline; state that only local mode does.

`docs/multiplayer-operations.md` must contain exact commands for local Worker/web startup, test execution, Cloudflare login/deploy, log inspection, protocol rollout order, and room-service rollback. It must explicitly warn operators never to log raw command payloads or credentials.

`docs/multiplayer-acceptance.md` must list two physical iPhones on separate networks, Safari plus installed-PWA launch, create/join/share, private Phase One cards, host permissions, pyramid lay-down, bus, reconnect, safe update, replay, 24-hour expiry verification through test time, and local offline play.

```markdown
# Multiplayer Operations

## Local development

Run `npm run dev -w @ridemybus/room-worker` and `npm run dev -w @ridemybus/web` in separate terminals.

## Production deployment

Run `npm run deploy -w @ridemybus/room-worker` before building and publishing `apps/web/dist`.

## Privacy rule

Never log raw commands, reconnect tokens, socket tickets, authoritative decks, or private Phase One card IDs.
```

- [ ] **Step 4: Run the final automated release gate**

Run from a clean checkout:

```bash
npm ci
npm run typecheck
npm test
npm run build
npm run test:e2e -w @ridemybus/web
git diff --check
git status --short
```

Expected: every command passes; `git diff --check` is silent; only intentional documentation/workflow changes appear before commit.

- [ ] **Step 5: Complete physical-iPhone acceptance**

Deploy to the private-beta Worker and Pages environments. Work through every checkbox in `docs/multiplayer-acceptance.md` using at least two physical iPhones on separate networks, including one installed PWA. Record device/iOS versions, test date, action latency observations, and failures directly in that document. Correct any failed requirement through a new test-first task before release.

```markdown
## Acceptance record

- [ ] Device A model, iOS version, Safari/PWA mode, and network recorded
- [ ] Device B model, iOS version, Safari/PWA mode, and network recorded
- [ ] Create, join, share, sequential deal, pyramid, bus, and replay completed
- [ ] Phase One private-card network frames inspected
- [ ] Disconnect pause and same-device reconnect completed
- [ ] Accepted-action propagation observed below one second
- [ ] Local mode completed after disabling network access
```

- [ ] **Step 6: Commit deployment and release documentation**

```bash
git add .github README.md docs .gitignore apps/room-worker/package.json package-lock.json
git commit -m "ci: deploy and verify remote multiplayer"
```

## Final Verification

After all task commits, export the deployed values for `VITE_ROOM_API_URL` and `VITE_ROOM_CONNECT_ORIGINS`, then run:

```bash
npm ci
npm run typecheck
npm test
npm run build
npm run test:e2e -w @ridemybus/web
git diff --check
git status --short --branch
```

Expected: all workspace tests, Workers-runtime integration tests, and WebKit multi-context tests pass; both production bundles build; no uncommitted files remain; the branch contains the design, plan, and focused implementation commits.

Review the deployed Worker logs and browser network frames during one physical round. Confirm that reconnect tokens, socket tickets, the undealt deck, and other players’ Phase One card IDs never appear outside their authorized boundary. Confirm accepted actions render across the physical phones within one second under the private-beta test conditions.
