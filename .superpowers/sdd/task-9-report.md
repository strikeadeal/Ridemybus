# Task 9 report — hibernating room WebSockets

## Scope implemented

- Added the public authenticated WebSocket upgrade route and single-use ticket consumption.
- Added hibernation attachments, per-seat tags, constructor recovery, and ping/pong auto-response.
- Enforced one persisted active socket per seat; stale replacement close/error callbacks cannot mark the replacement offline.
- Added strict command parsing, ack/error messages, durable accepted/rejected outcomes, and per-seat projected snapshots.
- Added immediate disconnect grace presence, deadline alarms, reconnection resume, and paused host command support through the existing policy.
- Added 24-hour expiry to a scrubbed tombstone and seven-day tombstone deletion scheduling.

## TDD evidence

- RED (socket): `test/websocket.test.ts` failed 2/2 because `/socket` returned 404 instead of 101.
- GREEN (socket): focused socket suite passed after upgrade/handler implementation.
- RED (lifecycle): tombstone test failed because serialized storage still contained `Secret Name`.
- GREEN (lifecycle): focused socket/lifecycle suite passed 4/4 after sensitive-state scrubbing and alarm correction.
- A replacement admission test exposed stale-socket broadcast failure (503). Root cause was a send to the replaced socket aborting admission; broadcasts now require attachment/persisted socket identity agreement and isolate stale-send exceptions.

## Independent range review

Reviewed the exact Task 9 diff against the brief after implementation.

- Critical findings: none.
- Important finding fixed via the replacement regression test: stale socket sends could fail a replacement upgrade.
- Important finding fixed via lifecycle RED/GREEN: the initial expiry implementation retained sensitive seat state.
- Minor notes: alarm transition coverage uses direct Durable Object alarm invocation; runtime eviction behavior is principally covered by constructor attachment reconciliation rather than a dedicated forced-eviction assertion.
- Re-review result: approved for Task 9 scope; no remaining Critical or Important findings identified.

## Verification

- Focused: 2 files, 4 tests passed.
- Room Worker full suite: 6 files, 39 tests passed.
- Monorepo typecheck: passed all workspaces.
- Worker dry-run build: passed.
- `git diff --check`: passed.
