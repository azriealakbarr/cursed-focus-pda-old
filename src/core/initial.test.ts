import { describe, expect, it } from 'vitest'
import { HOUR_MS } from './constants'
import { createInitialState } from './initial'

describe('createInitialState', () => {
  const now = 1_700_000_000_000
  const state = createInitialState(now)

  it('seeds three tasks at now-26h, now-2h and now+6h', () => {
    expect(state.tasks.map((t) => [t.dueAt, t.status])).toEqual([
      [now - 26 * HOUR_MS, 'GHOST'],
      [now - 2 * HOUR_MS, 'GHOST'],
      [now + 6 * HOUR_MS, 'PENDING'],
    ])
  })

  it('starts with no session, zero haunt, zero streak and zero offset', () => {
    expect(state.session).toBeNull()
    expect(state.hauntLevel).toBe(0)
    expect(state.streak).toBe(0)
    expect(state.clockOffsetMs).toBe(0)
  })

  it('has unique task ids', () => {
    expect(new Set(state.tasks.map((t) => t.id)).size).toBe(3)
  })

  it('is deterministic for the same now', () => {
    expect(createInitialState(now)).toEqual(state)
  })
})
