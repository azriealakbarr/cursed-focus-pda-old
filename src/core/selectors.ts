import type { AppState, HauntTier } from './types'

export function getEffectiveNow(state: AppState, now: number): number {
  return now + state.clockOffsetMs
}

/** Remaining session time derived from timestamps, or null when no session is active. */
export function getRemainingMs(state: AppState, now: number): number | null {
  const { session } = state
  if (session === null) return null
  const elapsed = getEffectiveNow(state, now) - session.startedAt
  return Math.max(0, Math.min(session.durationMs, session.durationMs - elapsed))
}

export function getGhostCount(state: AppState): number {
  return state.tasks.filter((task) => task.status === 'GHOST').length
}

export function tierFromGhosts(ghostCount: number): HauntTier {
  return Math.min(3, Math.max(0, ghostCount)) as HauntTier
}

export function tierFromLevel(level: number): HauntTier {
  return level < 25 ? 0 : level < 50 ? 1 : level < 75 ? 2 : 3
}

export function getHauntTier(state: AppState): HauntTier {
  return Math.max(
    tierFromGhosts(getGhostCount(state)),
    tierFromLevel(state.hauntLevel),
  ) as HauntTier
}
