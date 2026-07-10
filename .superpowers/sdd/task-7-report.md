# Task 7 report: authoritative room commands

## Implemented

- Added strict `CommandEnvelopeSchema` validation and public domain rejections.
- Added authoritative permission and phase checks through `allowedActionsFor`.
- Added global expected-revision enforcement with the specified semantic exception for still-current, still-held pyramid lay-downs.
- Persisted accepted and rejected outcomes for duplicate replay, bounded to 50 records per seat without incrementing revision for rejection.
- Added deterministic `GameDependencies` injection and production cryptographic deck creation.
- Mapped all protocol actions exhaustively to room or game-core transitions, including roster locking, replay, lobby return, completion, and end-round behavior.
- Added current pyramid-card and bus-index validation, stage-specific guess validation, self-target prevention, removed-seat credential cleanup, and single-increment accepted revisions with TTL refresh.

HTTP routing and WebSocket behavior were intentionally not added; production dependency wiring into request handling belongs to Tasks 8–9 because `RoomObject` currently has no command application path.

## TDD evidence

- Initial RED: focused command suite failed because `../src/room/commands` did not exist.
- Initial GREEN: 10 command tests passed.
- Review RED: 2 tests failed, proving stage-incompatible guesses were accepted and removed-seat tickets were retained.
- Review GREEN: 12 command tests passed.
- Cleanup RED: removed-seat processed outcomes remained.
- Cleanup GREEN: 12 command tests passed after pruning all removed-seat credentials/outcomes.

## Independent Task 7 review

Reviewed the complete Task 7 diff against every brief item after implementation.

- Critical findings: none.
- Important findings fixed via TDD: stage-incompatible guesses; removed-seat tickets and processed outcomes.
- Minor findings: `ProcessedCommand` outcome fields remain optional for compatibility with existing stored/test fixtures created before Task 7. New command execution always writes a complete accepted or rejected outcome.
- Re-review result: approved for the Task 7 scope.

## Verification

- Focused room command tests: 12/12 passed.
- Game-core tests: 167/167 passed.
- Full repository tests: game-core 167, protocol 15, room-worker 25, web 1; all passed.
- Full repository typecheck: passed.
- Room-worker dry-run build: passed.
- `git diff --check`: passed.
