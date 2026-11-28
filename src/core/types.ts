export type TaskStatus = 'PENDING' | 'GHOST' | 'EXORCISED'

export interface Task {
  id: string
  title: string
  /** Effective-time coordinates (real now + clockOffsetMs). */
  dueAt: number
  status: TaskStatus
}

export interface Session {
  taskId: string
  /** Effective-time coordinates. */
  startedAt: number
  durationMs: number
  distracted: boolean
}

export interface AppState {
  tasks: Task[]
  session: Session | null
  /** Integer, always within 0..100. */
  hauntLevel: number
  streak: number
  clockOffsetMs: number
}

export type HauntTier = 0 | 1 | 2 | 3

export type AppEvent =
  | { type: 'ADD_TASK'; id: string; title: string; dueInMs: number }
  | { type: 'FAST_FORWARD' }
  | { type: 'START_EXORCISM'; taskId: string }
  | { type: 'TAB_BLUR' }
  | { type: 'TAB_FOCUS' }
  | { type: 'COMPLETE_EXORCISM' }
  | { type: 'DEMO_INSTANT_EXORCISM' }
  | { type: 'TICK' }
  | { type: 'RESET' }
