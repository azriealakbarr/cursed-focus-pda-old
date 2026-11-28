# Tasks: Core Engine

Run `npx vitest run` after every task.

- [x] 1. Types and constants
  - [x] 1.1 Add `src/core/constants.ts` and `src/core/types.ts` (R1, R3.5, R6.1, R7)
  - [x] 1.2 Add `types.test.ts`: type shapes, constants, core purity scan (R1)
- [x] 2. Initial state
  - [x] 2.1 Add `src/core/initial.ts` with `createInitialState(now)` (R2.1, R2.2)
  - [x] 2.2 Add `initial.test.ts`: seed offsets, statuses, defaults, determinism
- [x] 3. Reducer
  - [x] 3.1 Add `normalize` and `reduce` with start and end normalization and runtime validation (R4, R9)
  - [x] 3.2 Implement `ADD_TASK`, `FAST_FORWARD`, `START_EXORCISM` (R3, R5, R6.1-6.3)
  - [x] 3.3 Implement `TAB_BLUR`, `TAB_FOCUS`, `COMPLETE_EXORCISM`, `DEMO_INSTANT_EXORCISM`, `TICK`, `RESET` (R2.3, R6.4-6.5, R7)
  - [x] 3.4 Add `reducer.test.ts`: per-event rules, clamping, normalization, invalid events, no mutation
  - [x] 3.5 Add `reducer.property.test.ts`: fast-check sequences of 10-50 events checking invariants 1-9 (R10.2)
- [x] 4. Selectors
  - [x] 4.1 Add `selectors.ts`: `getEffectiveNow`, `getRemainingMs`, `getGhostCount`, `tierFromGhosts`, `tierFromLevel`, `getHauntTier` (R3, R8)
  - [x] 4.2 Add `selectors.test.ts`: remaining time bounds, tier thresholds, max rule
- [x] 5. CI
  - [x] 5.1 Remove `--passWithNoTests` and its TODO from `.github/workflows/ci.yml` (R10.3)
