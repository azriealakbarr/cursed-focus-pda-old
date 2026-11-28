import { describe, expect, it } from 'vitest'
import { createInitialState } from './initial'
import {
  getEffectiveNow,
  getGhostCount,
  getHauntTier,
  getRemainingMs,
  tierFromGhosts,
  tierFromLevel,
} from './selectors'
import type { AppState, Task } from './types'

const NOW = 1_000_000
const D = 15 * 60 * 1000

function withSession(startedAt: number, clockOffsetMs = 0): AppState {
  return {
    ...createInitialState(NOW),
    clockOffsetMs,
    session: { taskId: 'seed-1', startedAt, durationMs: D, distracted: false },
  }
}

function ghosts(n: number): Task[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `g${i}`,
    title: 'G',
    dueAt: 0,
    status: 'GHOST' as const,
  }))
}

describe('getEffectiveNow', () => {
  it('adds clockOffsetMs to now', () => {
    expect(getEffectiveNow({ ...createInitialState(NOW), clockOffsetMs: 500 }, NOW)).toBe(NOW + 500)
  })
})

describe('getRemainingMs', () => {
  it('is null without a session', () => {
    expect(getRemainingMs(createInitialState(NOW), NOW)).toBeNull()
  })

  it('equals durationMs at startedAt', () => {
    expect(getRemainingMs(withSession(NOW), NOW)).toBe(D)
  })

  it('is derived from timestamps, so the same inputs give the same answer', () => {
    const s = withSession(NOW)
    expect(getRemainingMs(s, NOW + 60_000)).toBe(D - 60_000)
    expect(getRemainingMs(s, NOW + 60_000)).toBe(D - 60_000)
    expect(getRemainingMs(s, NOW + 120_000)).toBe(D - 120_000)
  })

  it('reaches exactly 0 at the end and stays 0 after days', () => {
    const s = withSession(NOW)
    expect(getRemainingMs(s, NOW + D)).toBe(0)
    expect(getRemainingMs(s, NOW + 5 * 24 * 3_600_000)).toBe(0)
  })

  it('never exceeds durationMs when now is before startedAt', () => {
    expect(getRemainingMs(withSession(NOW), NOW - 10_000)).toBe(D)
  })

  it('uses the clock offset', () => {
    expect(getRemainingMs(withSession(NOW + 1000, 1000), NOW)).toBe(D)
    expect(getRemainingMs(withSession(NOW, 24 * 3_600_000), NOW)).toBe(0)
  })
})

describe('haunt tier', () => {
  it('tierFromGhosts is min(3, count)', () => {
    expect([0, 1, 2, 3, 4, 10].map(tierFromGhosts)).toEqual([0, 1, 2, 3, 3, 3])
  })

  it('tierFromLevel uses thresholds 25, 50, 75', () => {
    const levels = [0, 24, 25, 49, 50, 74, 75, 100]
    expect(levels.map(tierFromLevel)).toEqual([0, 0, 1, 1, 2, 2, 3, 3])
  })

  it('getHauntTier is the max of both', () => {
    const base = { ...createInitialState(NOW), tasks: ghosts(1) }
    expect(getHauntTier({ ...base, hauntLevel: 0 })).toBe(1)
    expect(getHauntTier({ ...base, hauntLevel: 60 })).toBe(2)
    expect(getHauntTier({ ...base, tasks: ghosts(3), hauntLevel: 10 })).toBe(3)
    expect(getHauntTier({ ...base, tasks: [], hauntLevel: 80 })).toBe(3)
  })

  it('is 0 with no ghosts and level below 25', () => {
    expect(getHauntTier({ ...createInitialState(NOW), tasks: [], hauntLevel: 24 })).toBe(0)
  })

  it('counts only GHOST tasks', () => {
    expect(getGhostCount(createInitialState(NOW))).toBe(2)
  })

  it('is not stored in state', () => {
    expect(Object.keys(createInitialState(NOW))).not.toContain('hauntTier')
  })
})
