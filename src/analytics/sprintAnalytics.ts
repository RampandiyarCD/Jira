import type { JiraIssue, Sprint, SprintMetrics } from '@/models'
import { detectScopeAddition } from './changelogParser'
import { avgCycleTime } from './changelogParser'

// ─── Commitment vs Completion ─────────────────────────────────────────────────

export function calcCommitmentVsCompletion(
  issues: JiraIssue[],
  sprint: Sprint
): {
  committedIssues: number
  committedPoints: number
  completedIssues: number
  completedPoints: number
  spilloverIssues: number
  spilloverPoints: number
  addedIssues: number
  addedPoints: number
} {
  const startDate = sprint.startDate ?? new Date(0)

  const addedAfterStart = issues.filter((i) =>
    detectScopeAddition(i, sprint.id, startDate)
  )

  const originalIssues = issues.filter(
    (i) => !detectScopeAddition(i, sprint.id, startDate)
  )

  const completedIssues = issues.filter((i) => i.statusCategory === 'Done')
  const spilloverIssues = issues.filter(
    (i) => i.statusCategory !== 'Done' && originalIssues.includes(i)
  )

  const sum = (arr: JiraIssue[]) =>
    arr.reduce((acc, i) => acc + (i.storyPoints ?? 0), 0)

  return {
    committedIssues: originalIssues.length,
    committedPoints: sum(originalIssues),
    completedIssues: completedIssues.length,
    completedPoints: sum(completedIssues),
    spilloverIssues: spilloverIssues.length,
    spilloverPoints: sum(spilloverIssues),
    addedIssues: addedAfterStart.length,
    addedPoints: sum(addedAfterStart),
  }
}

// ─── Sprint Metrics ───────────────────────────────────────────────────────────

export function calcSprintMetrics(sprint: Sprint, issues: JiraIssue[]): SprintMetrics {
  const cv = calcCommitmentVsCompletion(issues, sprint)
  const blockerCount = issues.filter(
    (i) => i.blockers.length > 0 || i.status.toLowerCase().includes('block')
  ).length
  const ctHours = avgCycleTime(issues)

  const completionRate = cv.committedPoints > 0
    ? cv.completedPoints / cv.committedPoints
    : 0

  const spilloverRate = cv.committedIssues > 0
    ? cv.spilloverIssues / cv.committedIssues
    : 0

  const scopeCreepPercent = cv.committedIssues > 0
    ? cv.addedIssues / cv.committedIssues
    : 0

  return {
    sprint,
    plannedPoints: cv.committedPoints,
    completedPoints: cv.completedPoints,
    spilloverPoints: cv.spilloverPoints,
    addedPoints: cv.addedPoints,
    completionRate,
    spilloverRate,
    scopeCreepPercent,
    issueCount: issues.length,
    completedCount: cv.completedIssues,
    blockerCount,
    avgCycleTimeHours: ctHours,
  }
}


// ─── Scope Creep Issues ───────────────────────────────────────────────────────

export function getScopeCreepIssues(
  issues: JiraIssue[],
  sprint: Sprint
): JiraIssue[] {
  const startDate = sprint.startDate ?? new Date(0)
  return issues.filter((i) => detectScopeAddition(i, sprint.id, startDate))
}

// ─── Sprint Health Score (0–100) ─────────────────────────────────────────────

export function calcSprintHealthScore(metrics: SprintMetrics): number {
  // Completion rate: 0–40 pts
  const completionScore = Math.min(40, metrics.completionRate * 40)

  // Low spillover: 0–30 pts (0% spillover = 30, 100% = 0)
  const spilloverScore = Math.max(0, 30 - metrics.spilloverRate * 30)

  // Low blockers: 0–20 pts
  const blockerRatio = metrics.issueCount > 0 ? metrics.blockerCount / metrics.issueCount : 0
  const blockerScore = Math.max(0, 20 - blockerRatio * 40)

  // Low scope creep: 0–10 pts
  const scopeScore = Math.max(0, 10 - metrics.scopeCreepPercent * 20)

  return Math.round(completionScore + spilloverScore + blockerScore + scopeScore)
}

// ─── Delivery Confidence ──────────────────────────────────────────────────────

/**
 * Estimates confidence of completing a sprint based on current velocity.
 * Returns 0–1.
 */
export function estimateDeliveryConfidence(
  currentPoints: number,
  plannedPoints: number,
  daysElapsed: number,
  totalDays: number
): number {
  if (plannedPoints === 0) return 1
  if (totalDays === 0) return 0
  const expectedByNow = plannedPoints * (daysElapsed / totalDays)
  if (expectedByNow === 0) return 0.5
  return Math.min(1, currentPoints / expectedByNow)
}

// ─── Moving Average Velocity ──────────────────────────────────────────────────

export function getClosedSprintsSorted(sprintMetrics: SprintMetrics[]): SprintMetrics[] {
  return sprintMetrics
    .filter((sm) => sm.sprint.state === 'closed')
    .sort((a, b) => (a.sprint.startDate?.getTime() ?? 0) - (b.sprint.startDate?.getTime() ?? 0))
}

export function movingAverageVelocity(
  sprintMetrics: SprintMetrics[],
  window = 3
): number {
  const closed = getClosedSprintsSorted(sprintMetrics)

  if (!closed.length) return 0

  const recent = closed.slice(-window)
  const total = recent.reduce((acc, sm) => acc + sm.completedPoints, 0)
  return total / recent.length
}

