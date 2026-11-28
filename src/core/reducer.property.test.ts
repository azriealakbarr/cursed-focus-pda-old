import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { FAST_FORWARD_MS, HOUR_MS } from './constants'
import { createInitialState } from './initial'
import { reduce } from './reducer'
import { getEffectiveNow, getGhostCount, getHauntTier, getRemainingMs } from './selectors'
import type { AppEvent, AppState } from './types'

const ids = ['seed-1', 'seed-2', 'seed-3', 'a', 'b', 'c']

const validEvent: fc.Arbitrary<AppEvent> = fc.oneof(
  fc.record({
    type: fc.constant('ADD_TASK' as const),
    id: fc.constantFrom(...ids),
    title: fc.constantFrom('A', 'B', ' C '),
    dueInMs: fc.integer({ min: -3 * 24 * HOUR_MS, max: 3 * 24 * HOUR_MS }),
  }),
  fc.constant({ type: 'FAST_FORWARD' as const }),
  fc.record({ type: fc.constant('START_EXORCISM' as const), taskId: fc.constantFrom(...ids, 'missing') }),
  fc.constant({ type: 'TAB_BLUR' as const }),
  fc.constant({ type: 'TAB_FOCUS' as const }),
  fc.constant({ type: 'COMPLETE_EXORCISM' as const }),
  fc.constant({ type: 'DEMO_INSTANT_EXORCISM' as const }),
  fc.constant({ type: 'TICK' as const }),
  fc.constant({ type: 'RESET' as const }),
)

// Malformed events, cast to AppEvent to exercise runtime validation.
const invalidEvent: fc.Arbitrary<AppEvent> = fc.oneof(
  fc.anything().map((v) => v as AppEvent),
  fc.record({ type: fc.constant('ADD_TASK'), id: fc.anything(), title: fc.anything(), dueInMs: fc.anything() }).map((v) => v as unknown as AppEvent),
  fc.record({ type: fc.constant('START_EXORCISM'), taskId: fc.anything() }).map((v) => v as unknown as AppEvent),
  fc.constant({ type: 'ADD_TASK', id: 'z', title: 'Z', dueInMs: NaN } as AppEvent),
  fc.string().map((type) => ({ type }) as unknown as AppEvent),
)

const step = fc.record({
  event: fc.oneof({ weight: 9, arbitrary: validEvent }, { weight: 1, arbitrary: invalidEvent }),
  // Real time only moves forward: by 0 to 3 days per step, often by minutes.
  dt: fc.oneof(fc.integer({ min: 0, max: 20 * 60 * 1000 }), fc.integer({ min: 0, max: 3 * 24 * HOUR_MS })),
})

const sequence = fc.record({
  start: fc.integer({ min: 0, max: 2_000_000_000_000 }),
  steps: fc.array(step, { minLength: 10, maxLength: 50 }),
})

const DAYS = 24 * HOUR_MS
const REPORT = { numRuns: 300 }

function replay(
  start: number,
  steps: { event: AppEvent; dt: number }[],
  visit: (prev: AppState, next: AppState, event: AppEvent, now: number) => void,
) {
  let now = start
  let state = createInitialState(now)
  for (const { event, dt } of steps) {
    now += dt
    const next = reduce(state, event, now)
    visit(state, next, event, now)
    state = next
  }
}

describe('reducer invariants (random sequences of 10-50 events)', () => {
  it('1. hauntLevel is always an integer within 0..100', () => {
    fc.assert(
      fc.property(sequence, ({ start, steps }) => {
        replay(start, steps, (_p, s) => {
          expect(Number.isInteger(s.hauntLevel)).toBe(true)
          expect(s.hauntLevel).toBeGreaterThanOrEqual(0)
          expect(s.hauntLevel).toBeLessThanOrEqual(100)
        })
      }),
      REPORT,
    )
  })

  it('2. hauntTier is within 0..3 and equals max(tierFromGhosts, tierFromLevel)', () => {
    fc.assert(
      fc.property(sequence, ({ start, steps }) => {
        replay(start, steps, (_p, s) => {
          const g = Math.min(3, getGhostCount(s))
          const l = s.hauntLevel < 25 ? 0 : s.hauntLevel < 50 ? 1 : s.hauntLevel < 75 ? 2 : 3
          const tier = getHauntTier(s)
          expect(tier).toBeGreaterThanOrEqual(0)
          expect(tier).toBeLessThanOrEqual(3)
          expect(tier).toBe(Math.max(g, l))
          if (getGhostCount(s) === 0 && s.hauntLevel < 25) expect(tier).toBe(0)
          expect(Object.keys(s)).not.toContain('hauntTier')
        })
      }),
      REPORT,
    )
  })

  it('3. remaining time stays within 0..durationMs, even when now jumps by days', () => {
    fc.assert(
      fc.property(sequence, ({ start, steps }) => {
        replay(start, steps, (_p, s, _e, now) => {
          if (s.session === null) return
          for (const probe of [now, now + HOUR_MS, now + 2 * DAYS, now + 30 * DAYS]) {
            const r = getRemainingMs(s, probe)
            expect(r).not.toBeNull()
            expect(r!).toBeGreaterThanOrEqual(0)
            expect(r!).toBeLessThanOrEqual(s.session.durationMs)
          }
        })
      }),
      REPORT,
    )
  })

  it('4. an EXORCISED task never returns to GHOST or PENDING', () => {
    fc.assert(
      fc.property(sequence, ({ start, steps }) => {
        let exorcised = new Set<string>()
        replay(start, steps, (_p, s, e) => {
          if ((e as { type?: unknown } | null)?.type === 'RESET') exorcised = new Set()
          for (const id of exorcised) {
            expect(s.tasks.find((t) => t.id === id)?.status).toBe('EXORCISED')
          }
          for (const t of s.tasks) if (t.status === 'EXORCISED') exorcised.add(t.id)
        })
      }),
      REPORT,
    )
  })

  it('5. there is never more than one active session', () => {
    fc.assert(
      fc.property(sequence, ({ start, steps }) => {
        replay(start, steps, (p, s, e) => {
          expect(s.session === null || typeof s.session === 'object').toBe(true)
          expect(Array.isArray(s.session)).toBe(false)
          // START_EXORCISM while a session exists must not replace it.
          if (p.session !== null && (e as { type?: unknown } | null)?.type === 'START_EXORCISM' && s.session !== null) {
            expect(s.session.taskId).toBe(p.session.taskId)
            expect(s.session.startedAt).toBe(p.session.startedAt)
          }
        })
      }),
      REPORT,
    )
  })

  it('6. RESET deep-equals createInitialState(now) from any state and any now', () => {
    fc.assert(
      fc.property(sequence, fc.integer({ min: 0, max: 4_000_000_000_000 }), ({ start, steps }, resetNow) => {
        let last = createInitialState(start)
        replay(start, steps, (_p, s) => {
          last = s
        })
        expect(reduce(last, { type: 'RESET' }, resetNow)).toEqual(createInitialState(resetNow))
      }),
      REPORT,
    )
  })

  it('7. the reducer never throws for valid or invalid event sequences', () => {
    fc.assert(
      fc.property(sequence, ({ start, steps }) => {
        expect(() => replay(start, steps, () => {})).not.toThrow()
      }),
      REPORT,
    )
  })

  it('8. no task is PENDING with dueAt < effectiveNow after any event', () => {
    fc.assert(
      fc.property(sequence, ({ start, steps }) => {
        replay(start, steps, (_p, s, _e, now) => {
          const eff = getEffectiveNow(s, now)
          for (const t of s.tasks) expect(t.status === 'PENDING' && t.dueAt < eff).toBe(false)
        })
      }),
      REPORT,
    )
  })

  it('9. hauntLevel only decreases through COMPLETE_EXORCISM, DEMO_INSTANT_EXORCISM or RESET', () => {
    fc.assert(
      fc.property(sequence, ({ start, steps }) => {
        replay(start, steps, (p, s, e) => {
          if (s.hauntLevel < p.hauntLevel) {
            const type = (e as { type?: unknown } | null)?.type
            expect(['COMPLETE_EXORCISM', 'DEMO_INSTANT_EXORCISM', 'RESET']).toContain(type)
          }
        })
      }),
      REPORT,
    )
  })

  it('clockOffsetMs only grows by 24h per FAST_FORWARD and resets to 0 on RESET', () => {
    fc.assert(
      fc.property(sequence, ({ start, steps }) => {
        replay(start, steps, (p, s, e) => {
          const type = (e as { type?: unknown } | null)?.type
          if (type === 'FAST_FORWARD') expect(s.clockOffsetMs).toBe(p.clockOffsetMs + FAST_FORWARD_MS)
          else if (type === 'RESET') expect(s.clockOffsetMs).toBe(0)
          else expect(s.clockOffsetMs).toBe(p.clockOffsetMs)
        })
      }),
      REPORT,
    )
  })
})
