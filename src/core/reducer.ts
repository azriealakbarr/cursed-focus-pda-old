import {
  BLUR_HAUNT_INCREASE,
  EXORCISM_HAUNT_DECREASE,
  FAST_FORWARD_MS,
  HAUNT_LEVEL_MAX,
  HAUNT_LEVEL_MIN,
  SESSION_DURATION_MS,
} from './constants'
import { createInitialState } from './initial'
import { getEffectiveNow, getRemainingMs } from './selectors'
import type { AppEvent, AppState, Task } from './types'

function clampHaunt(level: number): number {
  return Math.min(HAUNT_LEVEL_MAX, Math.max(HAUNT_LEVEL_MIN, level))
}

/** Turns every PENDING task with dueAt < effectiveNow into GHOST. EXORCISED is never touched. */
export function normalize(state: AppState, effectiveNow: number): AppState {
  if (!state.tasks.some((t) => t.status === 'PENDING' && t.dueAt < effectiveNow)) {
    return state
  }
  return {
    ...state,
    tasks: state.tasks.map((t) =>
      t.status === 'PENDING' && t.dueAt < effectiveNow ? { ...t, status: 'GHOST' } : t,
    ),
  }
}

function exorcise(state: AppState, taskId: string): AppState {
  return {
    ...state,
    tasks: state.tasks.map((t): Task => (t.id === taskId ? { ...t, status: 'EXORCISED' } : t)),
    hauntLevel: clampHaunt(state.hauntLevel - EXORCISM_HAUNT_DECREASE),
    session: null,
  }
}

function apply(state: AppState, event: Record<string, unknown>, now: number): AppState {
  const effectiveNow = getEffectiveNow(state, now)

  switch (event.type) {
    case 'ADD_TASK': {
      const { id, title, dueInMs } = event
      if (typeof id !== 'string' || id === '') return state
      if (typeof title !== 'string' || title.trim() === '') return state
      if (typeof dueInMs !== 'number' || !Number.isFinite(dueInMs)) return state
      if (state.tasks.some((t) => t.id === id)) return state
      const task: Task = {
        id,
        title: title.trim(),
        dueAt: effectiveNow + dueInMs,
        status: 'PENDING',
      }
      return { ...state, tasks: [...state.tasks, task] }
    }

    case 'FAST_FORWARD':
      return { ...state, clockOffsetMs: state.clockOffsetMs + FAST_FORWARD_MS }

    case 'START_EXORCISM': {
      const { taskId } = event
      if (state.session !== null || typeof taskId !== 'string') return state
      const target = state.tasks.find((t) => t.id === taskId)
      if (target === undefined || target.status === 'EXORCISED') return state
      return {
        ...state,
        session: {
          taskId,
          startedAt: effectiveNow,
          durationMs: SESSION_DURATION_MS,
          distracted: false,
        },
      }
    }

    case 'TAB_BLUR':
      if (state.session === null) return state
      return {
        ...state,
        hauntLevel: clampHaunt(state.hauntLevel + BLUR_HAUNT_INCREASE),
        session: { ...state.session, distracted: true },
        streak: 0,
      }

    case 'COMPLETE_EXORCISM': {
      const { session } = state
      if (session === null || getRemainingMs(state, now) !== 0) return state
      if (!state.tasks.some((t) => t.id === session.taskId)) return state
      const done = exorcise(state, session.taskId)
      return { ...done, streak: session.distracted ? state.streak : state.streak + 1 }
    }

    case 'DEMO_INSTANT_EXORCISM': {
      if (state.session !== null) {
        const { taskId } = state.session
        if (!state.tasks.some((t) => t.id === taskId)) return state
        return exorcise(state, taskId)
      }
      const ghosts = state.tasks.filter((t) => t.status === 'GHOST')
      if (ghosts.length === 0) return state
      const oldest = ghosts.reduce((a, b) => (b.dueAt < a.dueAt ? b : a))
      return exorcise(state, oldest.id)
    }

    case 'RESET':
      return createInitialState(now)

    // TAB_FOCUS, TICK and unknown event types change nothing.
    default:
      return state
  }
}

export function reduce(state: AppState, event: AppEvent, now: number): AppState {
  const start = normalize(state, getEffectiveNow(state, now))
  if (typeof event !== 'object' || event === null) return start
  const next = apply(start, event as unknown as Record<string, unknown>, now)
  return normalize(next, getEffectiveNow(next, now))
}
