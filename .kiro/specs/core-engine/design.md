# Design: Core Engine

All code is in `src/core`. No imports from `react`, `window` or `document`. No `Date.now()`. Time is injected as `now`.

## Files
| File | Contents |
| --- | --- |
| `constants.ts` | `HOUR_MS`, `SESSION_DURATION_MS` (15 min), `FAST_FORWARD_MS` (24h), `BLUR_HAUNT_INCREASE` (10), `EXORCISM_HAUNT_DECREASE` (25), `HAUNT_LEVEL_MIN/MAX` |
| `types.ts` | `TaskStatus`, `Task`, `Session`, `AppState`, `HauntTier`, `AppEvent` |
| `initial.ts` | `createInitialState(now)` |
| `reducer.ts` | `reduce(state, event, now)`, `normalize(state, effectiveNow)` |
| `selectors.ts` | `getEffectiveNow`, `getRemainingMs`, `getGhostCount`, `tierFromGhosts`, `tierFromLevel`, `getHauntTier` |

`constants.ts` is the only file beyond the layout in `tech.md`. It keeps magic numbers out of the reducer and selectors.

## Types
```ts
type TaskStatus = 'PENDING' | 'GHOST' | 'EXORCISED'
interface Task { id: string; title: string; dueAt: number; status: TaskStatus }   // dueAt: effective time
interface Session { taskId: string; startedAt: number; durationMs: number; distracted: boolean } // startedAt: effective time
interface AppState { tasks: Task[]; session: Session | null; hauntLevel: number; streak: number; clockOffsetMs: number }
type HauntTier = 0 | 1 | 2 | 3
```
The event union is named `AppEvent` to avoid clashing with the DOM `Event`.

## Events
```ts
type AppEvent =
  | { type: 'ADD_TASK'; id: string; title: string; dueInMs: number }
  | { type: 'FAST_FORWARD' }
  | { type: 'START_EXORCISM'; taskId: string }
  | { type: 'TAB_BLUR' }
  | { type: 'TAB_FOCUS' }
  | { type: 'COMPLETE_EXORCISM' }
  | { type: 'DEMO_INSTANT_EXORCISM' }
  | { type: 'TICK' }
  | { type: 'RESET' }
```

## reduce(state, event, now)
```
start = normalize(state, now + state.clockOffsetMs)
if event is not an object: return start
next  = apply(start, event, now)            // effectiveNow computed from start
return normalize(next, now + next.clockOffsetMs)
```
- `apply` switches on `event.type` and validates payloads at runtime (the type system cannot protect against bad input from outside). Invalid, unknown and no-op events return `start`, so the final `normalize` makes the result the normalized state.
- `normalize` returns the same object when nothing changes, otherwise a new state with `PENDING && dueAt < effectiveNow` mapped to `GHOST`. No input is mutated.
- `FAST_FORWARD` changes `clockOffsetMs`, so the final normalization uses the new effective time.
- `RESET` returns `createInitialState(now)`.

### Event rules
| Event | Valid when | Effect |
| --- | --- | --- |
| `ADD_TASK` | non-empty unique `id`, non-blank `title`, finite `dueInMs` | append `PENDING` task, `dueAt = effectiveNow + dueInMs` |
| `FAST_FORWARD` | always | `clockOffsetMs += 24h` |
| `START_EXORCISM` | no session, task exists and is not `EXORCISED` | session with `startedAt = effectiveNow`, 15 min, `distracted = false` |
| `TAB_BLUR` | session active | `hauntLevel += 10` (clamped), `distracted = true`, `streak = 0` |
| `TAB_FOCUS`, `TICK` | always | no change besides normalization |
| `COMPLETE_EXORCISM` | session active and remaining = 0 | task `EXORCISED`, `hauntLevel -= 25` (clamped), `session = null`, `streak += 1` if not distracted |
| `DEMO_INSTANT_EXORCISM` | session active, or a `GHOST` exists | exorcise session task, else ghost with smallest `dueAt`. `hauntLevel -= 25`, session cleared, `streak` unchanged |
| `RESET` | always | `createInitialState(now)` |

## Selectors
```ts
getEffectiveNow(state, now)  = now + state.clockOffsetMs
getRemainingMs(state, now)   = session ? max(0, min(d, d - (effectiveNow - startedAt))) : null
getGhostCount(state)         = tasks with status GHOST
tierFromGhosts(n)            = min(3, n)
tierFromLevel(level)         = level < 25 ? 0 : level < 50 ? 1 : level < 75 ? 2 : 3
getHauntTier(state)          = max(tierFromGhosts(getGhostCount(state)), tierFromLevel(state.hauntLevel))
```
The timer is never decremented. Callers re-read `getRemainingMs` on each render.

## Testing
- `types.test.ts`: type shapes (`expectTypeOf`), constants, and a source scan that checks core files contain no `react`, `window`, `document`, `localStorage` or `Date.now`.
- `initial.test.ts`, `reducer.test.ts`, `selectors.test.ts`: unit tests per rule in the requirements.
- `reducer.property.test.ts`: fast-check, sequences of 10-50 events (about 90% valid, 10% malformed), with `now` advancing by minutes or up to 3 days per step. One property per invariant 1-9 from `tech.md`, plus a clock-offset property.
- Tests are not edited to make them pass. A failing test means a code fix or a documented conflict.

## Out of scope
UI, CSS, effects (timers, visibility listener, audio, storage), and persistence.
