import { HOUR_MS } from './constants'
import type { AppState } from './types'

export function createInitialState(now: number): AppState {
  return {
    tasks: [
      { id: 'seed-1', title: 'HAND IN ESSAY DRAFT', dueAt: now - 26 * HOUR_MS, status: 'GHOST' },
      { id: 'seed-2', title: 'REPLY TO LAB GROUP', dueAt: now - 2 * HOUR_MS, status: 'GHOST' },
      { id: 'seed-3', title: 'READ CHAPTER 4', dueAt: now + 6 * HOUR_MS, status: 'PENDING' },
    ],
    session: null,
    hauntLevel: 0,
    streak: 0,
    clockOffsetMs: 0,
  }
}
