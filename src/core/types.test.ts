import { describe, expect, expectTypeOf, it } from 'vitest'
import {
  BLUR_HAUNT_INCREASE,
  EXORCISM_HAUNT_DECREASE,
  FAST_FORWARD_MS,
  HAUNT_LEVEL_MAX,
  HAUNT_LEVEL_MIN,
  HOUR_MS,
  SESSION_DURATION_MS,
} from './constants'
import type { AppEvent, AppState, Session, Task, TaskStatus } from './types'

describe('types', () => {
  it('defines the AppState shape from tech.md', () => {
    expectTypeOf<AppState>().toEqualTypeOf<{
      tasks: Task[]
      session: Session | null
      hauntLevel: number
      streak: number
      clockOffsetMs: number
    }>()
  })

  it('defines the task statuses', () => {
    expectTypeOf<TaskStatus>().toEqualTypeOf<'PENDING' | 'GHOST' | 'EXORCISED'>()
  })

  it('defines the session shape', () => {
    expectTypeOf<Session>().toEqualTypeOf<{
      taskId: string
      startedAt: number
      durationMs: number
      distracted: boolean
    }>()
  })

  it('defines exactly the nine events', () => {
    expectTypeOf<AppEvent['type']>().toEqualTypeOf<
      | 'ADD_TASK'
      | 'FAST_FORWARD'
      | 'START_EXORCISM'
      | 'TAB_BLUR'
      | 'TAB_FOCUS'
      | 'COMPLETE_EXORCISM'
      | 'DEMO_INSTANT_EXORCISM'
      | 'TICK'
      | 'RESET'
    >()
  })

  it('ADD_TASK carries dueInMs', () => {
    expectTypeOf<Extract<AppEvent, { type: 'ADD_TASK' }>['dueInMs']>().toEqualTypeOf<number>()
  })
})

describe('constants', () => {
  it('match the rules in tech.md', () => {
    expect(SESSION_DURATION_MS).toBe(15 * 60 * 1000)
    expect(FAST_FORWARD_MS).toBe(24 * HOUR_MS)
    expect(BLUR_HAUNT_INCREASE).toBe(10)
    expect(EXORCISM_HAUNT_DECREASE).toBe(25)
    expect(HAUNT_LEVEL_MIN).toBe(0)
    expect(HAUNT_LEVEL_MAX).toBe(100)
  })
})

describe('core purity', () => {
  const sources = import.meta.glob('./*.ts', { query: '?raw', import: 'default', eager: true })
  const files = Object.entries(sources).filter(([path]) => !path.endsWith('.test.ts'))

  it('finds the core source files', () => {
    expect(files.length).toBeGreaterThanOrEqual(5)
  })

  it.each(files)('%s has no react, DOM or Date.now usage', (_path, source) => {
    const text = source as string
    expect(text).not.toMatch(/from ['"]react/)
    expect(text).not.toMatch(/\b(window|document|localStorage)\b/)
    expect(text).not.toMatch(/Date\.now/)
  })
})
