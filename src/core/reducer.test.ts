import { describe, expect, it } from 'vitest'
import { FAST_FORWARD_MS, HOUR_MS, SESSION_DURATION_MS } from './constants'
import { createInitialState } from './initial'
import { reduce } from './reducer'
import type { AppEvent, AppState } from './types'

const NOW = 1_700_000_000_000
const run = (state: AppState, events: AppEvent[], now = NOW) =>
  events.reduce((s, e) => reduce(s, e, now), state)
const bad = (e: unknown) => e as AppEvent
const status = (s: AppState, id: string) => s.tasks.find((t) => t.id === id)?.status

describe('ADD_TASK', () => {
  it('sets dueAt = effectiveNow + dueInMs', () => {
    const s0 = { ...createInitialState(NOW), clockOffsetMs: 3 * HOUR_MS }
    const s = reduce(s0, { type: 'ADD_TASK', id: 'x', title: 'X', dueInMs: HOUR_MS }, NOW)
    expect(s.tasks.at(-1)).toEqual({ id: 'x', title: 'X', dueAt: NOW + 4 * HOUR_MS, status: 'PENDING' })
  })

  it('a negative dueInMs becomes a GHOST immediately', () => {
    const s = reduce(createInitialState(NOW), { type: 'ADD_TASK', id: 'x', title: 'X', dueInMs: -1 }, NOW)
    expect(status(s, 'x')).toBe('GHOST')
  })

  it('dueInMs of 0 stays PENDING (dueAt is not < effectiveNow)', () => {
    const s = reduce(createInitialState(NOW), { type: 'ADD_TASK', id: 'x', title: 'X', dueInMs: 0 }, NOW)
    expect(status(s, 'x')).toBe('PENDING')
  })

  it.each([
    ['empty id', { type: 'ADD_TASK', id: '', title: 'X', dueInMs: 1 }],
    ['blank title', { type: 'ADD_TASK', id: 'x', title: '  ', dueInMs: 1 }],
    ['NaN dueInMs', { type: 'ADD_TASK', id: 'x', title: 'X', dueInMs: NaN }],
    ['Infinity dueInMs', { type: 'ADD_TASK', id: 'x', title: 'X', dueInMs: Infinity }],
    ['string dueInMs', { type: 'ADD_TASK', id: 'x', title: 'X', dueInMs: '5' }],
    ['duplicate id', { type: 'ADD_TASK', id: 'seed-1', title: 'X', dueInMs: 1 }],
  ])('ignores invalid payload: %s', (_name, event) => {
    const s0 = createInitialState(NOW)
    expect(reduce(s0, bad(event), NOW)).toEqual(s0)
  })
})

describe('FAST_FORWARD', () => {
  it('adds 24h to clockOffsetMs and normalizes at the end', () => {
    const s = reduce(createInitialState(NOW), { type: 'FAST_FORWARD' }, NOW)
    expect(s.clockOffsetMs).toBe(FAST_FORWARD_MS)
    expect(status(s, 'seed-3')).toBe('GHOST')
  })

  it('stacks', () => {
    expect(run(createInitialState(NOW), [{ type: 'FAST_FORWARD' }, { type: 'FAST_FORWARD' }]).clockOffsetMs).toBe(
      2 * FAST_FORWARD_MS,
    )
  })
})

describe('START_EXORCISM', () => {
  it('sets startedAt to effectiveNow, never raw now', () => {
    const s0 = { ...createInitialState(NOW), clockOffsetMs: FAST_FORWARD_MS }
    const s = reduce(s0, { type: 'START_EXORCISM', taskId: 'seed-1' }, NOW)
    expect(s.session).toEqual({
      taskId: 'seed-1',
      startedAt: NOW + FAST_FORWARD_MS,
      durationMs: SESSION_DURATION_MS,
      distracted: false,
    })
  })

  it('works on PENDING tasks', () => {
    expect(reduce(createInitialState(NOW), { type: 'START_EXORCISM', taskId: 'seed-3' }, NOW).session?.taskId).toBe('seed-3')
  })

  it('is a no-op while a session is active', () => {
    const s1 = reduce(createInitialState(NOW), { type: 'START_EXORCISM', taskId: 'seed-1' }, NOW)
    expect(reduce(s1, { type: 'START_EXORCISM', taskId: 'seed-2' }, NOW + 1000)).toEqual(s1)
  })

  it('is a no-op for unknown, EXORCISED or malformed targets', () => {
    const s0 = createInitialState(NOW)
    expect(reduce(s0, { type: 'START_EXORCISM', taskId: 'nope' }, NOW)).toEqual(s0)
    expect(reduce(s0, bad({ type: 'START_EXORCISM' }), NOW)).toEqual(s0)
    const done = run(s0, [{ type: 'DEMO_INSTANT_EXORCISM' }])
    expect(reduce(done, { type: 'START_EXORCISM', taskId: 'seed-1' }, NOW).session).toBeNull()
  })
})

describe('TAB_BLUR / TAB_FOCUS', () => {
  const started = reduce(createInitialState(NOW), { type: 'START_EXORCISM', taskId: 'seed-1' }, NOW)

  it('during a session adds 10, marks distracted, zeroes streak, keeps the session', () => {
    const s = reduce({ ...started, streak: 4 }, { type: 'TAB_BLUR' }, NOW)
    expect(s.hauntLevel).toBe(10)
    expect(s.session?.distracted).toBe(true)
    expect(s.streak).toBe(0)
    expect(s.session?.taskId).toBe('seed-1')
  })

  it('applies per blur event', () => {
    expect(run(started, [{ type: 'TAB_BLUR' }, { type: 'TAB_BLUR' }, { type: 'TAB_BLUR' }]).hauntLevel).toBe(30)
  })

  it('clamps at 100', () => {
    const s = run({ ...started, hauntLevel: 95 }, [{ type: 'TAB_BLUR' }, { type: 'TAB_BLUR' }])
    expect(s.hauntLevel).toBe(100)
  })

  it('without a session is a no-op (streak kept)', () => {
    const s0 = { ...createInitialState(NOW), streak: 3 }
    expect(reduce(s0, { type: 'TAB_BLUR' }, NOW)).toEqual(s0)
  })

  it('TAB_FOCUS has no effect', () => {
    const s = reduce(started, { type: 'TAB_BLUR' }, NOW)
    expect(reduce(s, { type: 'TAB_FOCUS' }, NOW)).toEqual(s)
  })
})

describe('COMPLETE_EXORCISM', () => {
  const started = reduce(createInitialState(NOW), { type: 'START_EXORCISM', taskId: 'seed-1' }, NOW)
  const end = NOW + SESSION_DURATION_MS

  it('is a no-op without a session', () => {
    const s0 = createInitialState(NOW)
    expect(reduce(s0, { type: 'COMPLETE_EXORCISM' }, NOW)).toEqual(s0)
  })

  it('is a no-op while time remains', () => {
    expect(reduce(started, { type: 'COMPLETE_EXORCISM' }, end - 1)).toEqual(started)
  })

  it('succeeds at remaining 0: exorcises, -25 (clamped), clears session, streak +1', () => {
    const s0 = { ...started, hauntLevel: 30, streak: 2 }
    const s = reduce(s0, { type: 'COMPLETE_EXORCISM' }, end)
    expect(status(s, 'seed-1')).toBe('EXORCISED')
    expect(s.hauntLevel).toBe(5)
    expect(s.session).toBeNull()
    expect(s.streak).toBe(3)
  })

  it('clamps hauntLevel at 0', () => {
    expect(reduce({ ...started, hauntLevel: 10 }, { type: 'COMPLETE_EXORCISM' }, end).hauntLevel).toBe(0)
  })

  it('keeps streak when the session was distracted', () => {
    const blurred = reduce(started, { type: 'TAB_BLUR' }, NOW)
    const s0 = { ...blurred, streak: 2 }
    expect(s0.session?.distracted).toBe(true)
    expect(reduce(s0, { type: 'COMPLETE_EXORCISM' }, end).streak).toBe(2)
  })

  it('succeeds after FAST_FORWARD because offset moves effective time', () => {
    const s = run(started, [{ type: 'FAST_FORWARD' }, { type: 'COMPLETE_EXORCISM' }])
    expect(status(s, 'seed-1')).toBe('EXORCISED')
  })
})

describe('DEMO_INSTANT_EXORCISM', () => {
  it('with a session completes that task regardless of time, streak unchanged', () => {
    const started = {
      ...reduce(createInitialState(NOW), { type: 'START_EXORCISM', taskId: 'seed-3' }, NOW),
      hauntLevel: 40,
      streak: 2,
    }
    const s = reduce(started, { type: 'DEMO_INSTANT_EXORCISM' }, NOW)
    expect(status(s, 'seed-3')).toBe('EXORCISED')
    expect(s.hauntLevel).toBe(15)
    expect(s.streak).toBe(2)
    expect(s.session).toBeNull()
  })

  it('without a session exorcises the most overdue ghost', () => {
    const s = reduce({ ...createInitialState(NOW), hauntLevel: 50 }, { type: 'DEMO_INSTANT_EXORCISM' }, NOW)
    expect(status(s, 'seed-1')).toBe('EXORCISED')
    expect(status(s, 'seed-2')).toBe('GHOST')
    expect(s.hauntLevel).toBe(25)
  })

  it('is a no-op with no session and no ghosts', () => {
    const s0 = { ...createInitialState(NOW), tasks: [], hauntLevel: 30 }
    expect(reduce(s0, { type: 'DEMO_INSTANT_EXORCISM' }, NOW)).toEqual(s0)
  })
})

describe('TICK and RESET', () => {
  it('TICK changes nothing but normalization', () => {
    const s0 = createInitialState(NOW)
    expect(reduce(s0, { type: 'TICK' }, NOW)).toEqual(s0)
    expect(status(reduce(s0, { type: 'TICK' }, NOW + 7 * HOUR_MS), 'seed-3')).toBe('GHOST')
  })

  it('RESET returns createInitialState(now) with offset 0', () => {
    const dirty = run(createInitialState(NOW), [{ type: 'FAST_FORWARD' }, { type: 'DEMO_INSTANT_EXORCISM' }])
    expect(reduce(dirty, { type: 'RESET' }, NOW + 99)).toEqual(createInitialState(NOW + 99))
  })
})

describe('normalization', () => {
  it('runs at the start: PENDING past due becomes GHOST even on a no-op event', () => {
    const s = reduce(createInitialState(NOW), { type: 'TAB_FOCUS' }, NOW + 7 * HOUR_MS)
    expect(status(s, 'seed-3')).toBe('GHOST')
  })

  it('invalid and unknown events return the normalized state, not the raw input', () => {
    const s0 = createInitialState(NOW)
    const later = NOW + 7 * HOUR_MS
    for (const e of [bad({ type: 'NOPE' }), bad(null), bad(undefined), bad(42), bad('TICK'), bad({})]) {
      expect(status(reduce(s0, e, later), 'seed-3')).toBe('GHOST')
    }
  })

  it('runs at the end using the post-event effective time', () => {
    const s = reduce(createInitialState(NOW), { type: 'FAST_FORWARD' }, NOW)
    expect(status(s, 'seed-3')).toBe('GHOST')
  })

  it('never touches EXORCISED tasks', () => {
    const s = run(createInitialState(NOW), [{ type: 'DEMO_INSTANT_EXORCISM' }, { type: 'FAST_FORWARD' }])
    expect(status(s, 'seed-1')).toBe('EXORCISED')
  })

  it('does not mutate the input state', () => {
    const s0 = createInitialState(NOW)
    const copy = structuredClone(s0)
    reduce(s0, { type: 'FAST_FORWARD' }, NOW)
    expect(s0).toEqual(copy)
  })
})

describe('invalid events never throw', () => {
  it.each([null, undefined, 0, 'x', [], {}, { type: 5 }, { type: 'ADD_TASK' }, { type: 'START_EXORCISM', taskId: {} }])(
    'handles %j',
    (e) => {
      expect(() => reduce(createInitialState(NOW), bad(e), NOW)).not.toThrow()
    },
  )
})
