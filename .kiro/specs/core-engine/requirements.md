# Requirements: Core Engine

Scope: the pure TypeScript core in `src/core` (types, initial state, reducer, selectors), its tests, and removal of `--passWithNoTests` from CI. No UI, no CSS, no effects. Source of truth for rules: `.kiro/steering/tech.md`.

Terms: **now** is real epoch ms passed by the caller. **effectiveNow** is `now + state.clockOffsetMs`. **Normalization** turns every `PENDING` task with `dueAt < effectiveNow` into `GHOST`.

## R1. State model
1. The core SHALL define `AppState` as `{ tasks, session, hauntLevel, streak, clockOffsetMs }`.
2. The core SHALL define task status as one of `PENDING`, `GHOST`, `EXORCISED`.
3. The core SHALL define `session` as `null` or `{ taskId, startedAt, durationMs, distracted }`.
4. The core SHALL NOT store the haunt tier in `AppState`.
5. WHEN any event is reduced, THE core SHALL NOT import from `react`, `window` or `document`, and SHALL NOT call `Date.now()`.
6. THE core SHALL keep at most one active session in `AppState`.

## R2. Initial state and reset
1. WHEN `createInitialState(now)` is called, THE core SHALL return three tasks due at `now - 26h` (`GHOST`), `now - 2h` (`GHOST`) and `now + 6h` (`PENDING`).
2. WHEN `createInitialState(now)` is called, THE core SHALL set `hauntLevel = 0`, `streak = 0`, `session = null` and `clockOffsetMs = 0`.
3. WHEN `RESET` is reduced with any state and any `now`, THE reducer SHALL return a value deep-equal to `createInitialState(now)`.

## R3. Time
1. THE core SHALL compute `effectiveNow` with the selector `getEffectiveNow(state, now)` as `now + clockOffsetMs`.
2. THE core SHALL store every timestamp in state (`dueAt`, `startedAt`) in effective-time coordinates.
3. THE core SHALL derive remaining time as `max(0, min(durationMs, durationMs - (effectiveNow - startedAt)))` and SHALL NOT decrement any stored counter.
4. WHILE no session is active, `getRemainingMs` SHALL return `null`.
5. WHEN `FAST_FORWARD` is reduced, THE reducer SHALL add 24 hours to `clockOffsetMs`.
6. WHEN `RESET` is reduced, THE reducer SHALL set `clockOffsetMs` to 0.
7. WHEN `now` jumps forward by days, THE remaining time SHALL stay within `0..durationMs`.

## R4. Normalization
1. WHEN any event is reduced, THE reducer SHALL normalize the input state with the effective time before the event, before applying the event.
2. WHEN any event has been applied, THE reducer SHALL normalize the result with the effective time after the event (including a changed `clockOffsetMs`).
3. THE normalization SHALL NOT change `EXORCISED` tasks.
4. IF an event is invalid, unknown or a no-op, THEN THE reducer SHALL return the normalized state, not the raw input state.
5. WHEN any event has been reduced, THE result SHALL contain no `PENDING` task with `dueAt < effectiveNow`.
6. THE reducer SHALL NOT mutate its input state.

## R5. Tasks
1. WHEN `ADD_TASK` carries a non-empty unique `id`, a non-blank `title` and a finite `dueInMs` (which may be negative), THE reducer SHALL append a `PENDING` task with `dueAt = effectiveNow + dueInMs`.
2. IF an `ADD_TASK` payload is malformed or its `id` already exists, THEN THE reducer SHALL treat the event as invalid.
3. THE status of a task SHALL only move `PENDING -> GHOST`, `GHOST -> EXORCISED` or `PENDING -> EXORCISED`.
4. WHILE a task is `EXORCISED`, THE reducer SHALL NOT change it back to `GHOST` or `PENDING`.

## R6. Exorcism sessions
1. WHEN `START_EXORCISM` targets an existing `PENDING` or `GHOST` task AND no session is active, THE reducer SHALL set `session = { taskId, startedAt: effectiveNow, durationMs: 15 minutes, distracted: false }`.
2. THE reducer SHALL NOT use the raw `now` as `startedAt`.
3. IF a session is already active, or the target is missing or `EXORCISED`, THEN `START_EXORCISM` SHALL be invalid.
4. WHEN `COMPLETE_EXORCISM` is reduced AND a session is active AND its remaining time is 0, THE reducer SHALL set the task to `EXORCISED`, subtract 25 from `hauntLevel`, set `session = null`, and add 1 to `streak` only if `session.distracted` is false.
5. IF no session is active or remaining time is above 0, THEN `COMPLETE_EXORCISM` SHALL be invalid.

## R7. Haunt level
1. THE `hauntLevel` SHALL always be an integer within 0..100 (clamped after every change).
2. WHEN `TAB_BLUR` is reduced AND a session is active, THE reducer SHALL add 10 to `hauntLevel`, set `session.distracted = true` and set `streak = 0`, per blur event, without cancelling the session.
3. IF `TAB_BLUR` is reduced AND no session is active, THEN THE reducer SHALL treat it as a no-op.
4. WHEN `TAB_FOCUS` is reduced, THE reducer SHALL change nothing except normalization.
5. WHEN `DEMO_INSTANT_EXORCISM` is reduced AND a session is active, THE reducer SHALL exorcise that session's task regardless of remaining time, subtract 25 from `hauntLevel`, set `session = null`, and leave `streak` unchanged.
6. WHEN `DEMO_INSTANT_EXORCISM` is reduced AND no session is active AND at least one `GHOST` exists, THE reducer SHALL exorcise the `GHOST` with the smallest `dueAt`, subtract 25 from `hauntLevel`, and leave `streak` unchanged.
7. IF `DEMO_INSTANT_EXORCISM` is reduced AND no session is active AND no `GHOST` exists, THEN THE reducer SHALL treat it as a no-op.
8. THE `hauntLevel` SHALL only decrease through `COMPLETE_EXORCISM`, `DEMO_INSTANT_EXORCISM` or `RESET`.

## R8. Haunt tier
1. THE core SHALL expose `getHauntTier(state)` as a selector that returns `max(tierFromGhosts, tierFromLevel)`.
2. THE `tierFromGhosts` SHALL be `min(3, ghostCount)`.
3. THE `tierFromLevel` SHALL be 0 below 25, 1 below 50, 2 below 75, otherwise 3.
4. THE tier SHALL always be within 0..3, and SHALL be 0 when there are no ghosts and `hauntLevel < 25`.

## R9. Robustness
1. THE reducer SHALL NOT throw for any valid or invalid event, including `null`, `undefined`, unknown `type` and malformed payloads.
2. IF an event is invalid, THEN THE reducer SHALL return the normalized state with no other change.
3. WHEN `TICK` is reduced, THE reducer SHALL change nothing except normalization.

## R10. Verification
1. THE test suite SHALL include unit tests for types and constants, `createInitialState`, the reducer and the selectors.
2. THE test suite SHALL include fast-check property tests that run random sequences of 10 to 50 events, including invalid events, and check the 9 invariants listed in `tech.md`.
3. WHEN real test files exist, THE CI workflow SHALL run `npx vitest run` without `--passWithNoTests`, so an empty test suite fails CI.

## Assumptions (not defined in tech.md)
- `ADD_TASK` also carries `id` and `title`, because the core is pure and cannot generate ids.
- Seed task ids are `seed-1..3`. Seed titles are `HAND IN ESSAY DRAFT`, `REPLY TO LAB GROUP`, `READ CHAPTER 4`.
- `DEMO_INSTANT_EXORCISM` with an active session also clears the session, to keep the one-session rule consistent.
- A task due exactly at `effectiveNow` is still `PENDING` (the rule is strict `<`).
