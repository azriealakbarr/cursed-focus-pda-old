# Tech rules: Cursed Focus PDA

## Stack (fixed, do not add libraries without asking)
- Vite + React + TypeScript (strict mode, no `any`)
- Plain CSS with CSS variables (no Tailwind, no CSS-in-JS)
- Vitest for tests, fast-check for property-based tests
- Fonts via `@fontsource` packages (open licenses only)
- Static deploy (Vercel or Netlify). No backend. Persistence with `localStorage`, every read/write wrapped in try/catch.

## Architecture
The game logic is a pure core, fully separated from React and the DOM.

```
src/
  core/        pure TypeScript, NO imports from react, window, document
    types.ts       Task, Session, AppState, Event types
    initial.ts     createInitialState(now) with seed data
    reducer.ts     reduce(state, event, now) -> state
    selectors.ts   getEffectiveNow, getRemainingMs, getHauntTier
    *.test.ts      unit + property-based tests
  effects/     timers, visibility listener, audio, storage
  ui/          React components (dumb, read state, dispatch events)
  styles/      tokens.css, device.css, glitch.css
```

## Hard rules
1. **Time is injected.** Core functions receive `now: number` (real epoch ms). Never call `Date.now()` inside `src/core`.
2. **Timer is timestamp-based.** Remaining time = `max(0, min(durationMs, durationMs - (effectiveNow - startedAt)))`. `setInterval` only triggers a re-render (every 500-1000 ms). It never subtracts seconds.
3. **Demo clock offset lives in state.** `AppState.clockOffsetMs` starts at 0. `effectiveNow = now + clockOffsetMs` (selector `getEffectiveNow`). All comparisons (task `dueAt`, session timer) use `effectiveNow`. `FAST_FORWARD` adds 24h to `clockOffsetMs`. `RESET` sets it back to 0. Effects and UI always pass the real `now`.
4. **Haunt tier drives visuals via data attribute.** Root container gets `data-haunt-tier="0|1|2|3"`. CSS reads it. React does not compute styles for glitches.
5. **Audio:** Web Audio API oscillator beeps only. Create the AudioContext after the first user gesture (browser autoplay policy). No audio files.
6. **Sprites:** inline SVG pixel art, original, `shape-rendering: crispEdges`.
7. **All game rules live in `src/core`.** UI and demo buttons only dispatch events. No shortcuts, no state mutations outside the reducer.
8. Work in small modules. One task per prompt. Run `vitest run` before every commit.

## State model
- `AppState`: `tasks`, `session` (null or `{ taskId, startedAt, durationMs, distracted }`), `hauntLevel`, `streak`, `clockOffsetMs`.
- Task status: `PENDING` -> `GHOST` -> `EXORCISED`. A `PENDING` task can also become `EXORCISED` through a completed sprint.
- **Normalization:** the reducer runs a normalization step at the start AND at the end of every event. The end step uses the effective time after the event was applied (so after `FAST_FORWARD` changed `clockOffsetMs`). It turns every `PENDING` task with `dueAt < effectiveNow` into `GHOST`. `EXORCISED` is never touched. Invalid or no-op events return the **normalized** state, never the raw input state.
- **Time coordinates:** every timestamp stored in state (`dueAt`, `startedAt`) is in effective-time coordinates. `ADD_TASK` carries `dueInMs` (may be negative) and sets `dueAt = effectiveNow + dueInMs`. The UI never shows absolute clock times for due dates. It shows a relative label computed from `dueAt - effectiveNow`, for example `DUE IN 6H` or `2H OVERDUE`.
- `EXORCISED` never goes back to `GHOST` or `PENDING`.
- At most one active session at any time.

### hauntLevel rules (integer, always clamped to 0..100)
- `TAB_BLUR` while a session is active: `hauntLevel += 10`, `session.distracted = true`, `streak = 0`. This applies per blur event. The session is NOT cancelled.
- `TAB_BLUR` without an active session: no-op. `TAB_FOCUS`: no effect.
- `COMPLETE_EXORCISM`: valid only when a session is active and its remaining time is 0. Task becomes `EXORCISED`, `hauntLevel -= 25`, session becomes null, `streak += 1` only if `session.distracted` is false.
- `DEMO_INSTANT_EXORCISM` (demo only, but implemented in core and covered by tests): same effect on task status and `hauntLevel` as a successful `COMPLETE_EXORCISM`, without changing `streak`. If a session is active, it completes that session's task. Else if at least one `GHOST` exists, it exorcises the most overdue ghost (smallest `dueAt`). Else it is a no-op.
- `START_EXORCISM`: valid only if no session is active and the target task is `PENDING` or `GHOST`. Otherwise no-op. On success it sets `startedAt = effectiveNow` (never the raw `now`), `durationMs = 15 minutes`, `distracted = false`.
- `RESET`: returns `createInitialState(now)`.

### hauntTier (derived by selector, NOT stored)
```
tierFromGhosts = min(3, ghostCount)
tierFromLevel  = level < 25 ? 0 : level < 50 ? 1 : level < 75 ? 2 : 3
hauntTier      = max(tierFromGhosts, tierFromLevel)
```
Meaning: 0 = clean, 1 = light disturbance, 2 = LCD flicker, 3 = screen full of ghosts.

### createInitialState(now) (seed data, part of core)
- Three tasks with due times relative to `now`: `now - 26h` (GHOST), `now - 2h` (GHOST), `now + 6h` (PENDING).
- `hauntLevel = 0`, `streak = 0`, `session = null`, `clockOffsetMs = 0`.
- Used on first load and by `RESET`.

## Events
`ADD_TASK`, `FAST_FORWARD`, `START_EXORCISM`, `TAB_BLUR`, `TAB_FOCUS`, `COMPLETE_EXORCISM`, `DEMO_INSTANT_EXORCISM`, `TICK`, `RESET`.
Invalid events return the normalized state with no other change, and never throw.

## Invariants (must be covered by fast-check sequence tests, random sequences of 10-50 events)
1. `hauntLevel` is always an integer within 0..100.
2. `getHauntTier(state)` is always within 0..3 and equals `max(tierFromGhosts, tierFromLevel)`. With zero ghosts and `hauntLevel < 25`, the tier is 0.
3. Remaining time is never negative and never above `durationMs`, even if `now` jumps forward by days.
4. An `EXORCISED` task never returns to `GHOST` or `PENDING`, whatever events follow.
5. There is never more than one active session.
6. For any state and any `now`: `reduce(state, RESET, now)` deep-equals `createInitialState(now)`.
7. The reducer never throws for any valid or invalid event sequence.
8. After any event (including invalid and no-op ones, and including `FAST_FORWARD` and `ADD_TASK` with a past `dueInMs`), no task is `PENDING` with `dueAt < effectiveNow`.
9. `hauntLevel` only decreases through `COMPLETE_EXORCISM`, `DEMO_INSTANT_EXORCISM`, or `RESET`.

## Testing
- Run `vitest run` before every commit and before opening any pull request.
- Property tests live next to the reducer and use fast-check generated event arrays.
- Never edit a test just to make it pass. If a test fails, fix the code or report the conflict in the spec.
