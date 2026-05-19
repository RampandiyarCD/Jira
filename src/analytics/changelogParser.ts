import type { JiraIssue, StatusTransition } from '@/models'
import { DONE_STATUSES, IN_PROGRESS_STATUSES } from '@/services/normalizer'

// ─── Cycle Time ───────────────────────────────────────────────────────────────

const BLOCKED_STATUSES = new Set([
  'blocked',
  'impediment',
  'on hold',
  'waiting',
])

/**
 * Calculates cycle time: first transition INTO active work → resolution.
 * Returns hours or null if not calculable.
 */
export function calcCycleTime(issue: JiraIssue): number | null {
  if (!issue.transitions.length) return null

  const firstActiveTransition = issue.transitions.find((t) =>
    IN_PROGRESS_STATUSES.has(t.toStatus.toLowerCase())
  )

  const doneTransition = [...issue.transitions]
    .reverse()
    .find((t) => DONE_STATUSES.has(t.toStatus.toLowerCase()))

  if (!firstActiveTransition || !doneTransition) return null

  const start = firstActiveTransition.timestamp
  const end = doneTransition.timestamp

  if (end <= start) return null

  return (end.getTime() - start.getTime()) / (1000 * 60 * 60)
}

/**
 * Calculates lead time: issue creation → resolution.
 */
export function calcLeadTime(issue: JiraIssue): number | null {
  if (!issue.resolutionDate) return null
  return (issue.resolutionDate.getTime() - issue.created.getTime()) / (1000 * 60 * 60)
}

/**
 * Calculates total time spent in blocked/on-hold statuses.
 */
export function calcBlockedDuration(issue: JiraIssue): number {
  return issue.transitions
    .filter((t) => BLOCKED_STATUSES.has(t.fromStatus.toLowerCase()))
    .reduce((acc, t) => acc + t.durationMs / (1000 * 60 * 60), 0)
}

/**
 * Calculates time spent in each status (hours).
 */
export function calcTimeInStatus(issue: JiraIssue): Record<string, number> {
  const timeMap: Record<string, number> = {}

  // Add time in initial status (created → first transition)
  const firstTransition = issue.transitions[0]
  if (firstTransition) {
    const initialDuration =
      (firstTransition.timestamp.getTime() - issue.created.getTime()) / (1000 * 60 * 60)
    const initialStatus = firstTransition.fromStatus
    timeMap[initialStatus] = (timeMap[initialStatus] ?? 0) + initialDuration
  }

  // Add time in each subsequent status
  for (const t of issue.transitions) {
    const hours = t.durationMs / (1000 * 60 * 60)
    const status = t.toStatus
    timeMap[status] = (timeMap[status] ?? 0) + hours
  }

  return timeMap
}

// ─── Sprint Carry Forward (Spillover) ────────────────────────────────────────

/**
 * Detects if an issue was carried forward across sprint boundaries.
 * Looks for sprint field changes in changelog.
 */
export function detectSprintCarryForward(issue: JiraIssue): {
  isSpillover: boolean
  spilloverCount: number
} {
  const sprintChanges = issue.changelog.filter((entry) =>
    entry.items.some((item) => item.field === 'Sprint')
  )

  if (sprintChanges.length === 0) return { isSpillover: false, spilloverCount: 0 }

  // Count how many times the sprint field changed (= carried forward)
  return {
    isSpillover: sprintChanges.length > 0,
    spilloverCount: sprintChanges.length,
  }
}

/**
 * Detects if an issue was added to a sprint after it started (scope creep).
 * Needs sprint start date for comparison.
 */
export function detectScopeAddition(
  issue: JiraIssue,
  sprintId: number,
  sprintStartDate: Date
): boolean {
  const sprintAdditions = issue.changelog.filter((entry) => {
    const sprintItem = entry.items.find((item) => item.field === 'Sprint')
    if (!sprintItem) return false
    // Check if this sprint was added (not just moved)
    const toString = sprintItem.toString ?? ''
    return toString.includes(String(sprintId)) && new Date(entry.created) > sprintStartDate
  })
  return sprintAdditions.length > 0
}

// ─── Enrich Issues with Computed Fields ──────────────────────────────────────

/**
 * Enriches a normalized issue with all computed changelog-based metrics.
 */
export function enrichIssue(issue: JiraIssue): JiraIssue {
  const cycleTimeHours = calcCycleTime(issue)
  const leadTimeHours = calcLeadTime(issue)
  const blockedDurationHours = calcBlockedDuration(issue)
  const { isSpillover, spilloverCount } = detectSprintCarryForward(issue)

  return {
    ...issue,
    cycleTimeHours,
    leadTimeHours,
    blockedDurationHours,
    isSpillover,
    spilloverCount,
  }
}

/**
 * Enriches a batch of issues.
 */
export function enrichIssues(issues: JiraIssue[]): JiraIssue[] {
  return issues.map(enrichIssue)
}

// ─── Aggregate Helpers ────────────────────────────────────────────────────────

export function avgCycleTime(issues: JiraIssue[]): number | null {
  const times = issues
    .map((i) => i.cycleTimeHours)
    .filter((t): t is number => t !== null)
  if (!times.length) return null
  return times.reduce((a, b) => a + b, 0) / times.length
}

export function medianCycleTime(issues: JiraIssue[]): number | null {
  const times = issues
    .map((i) => i.cycleTimeHours)
    .filter((t): t is number => t !== null)
    .sort((a, b) => a - b)
  if (!times.length) return null
  const mid = Math.floor(times.length / 2)
  return times.length % 2 !== 0
    ? times[mid]
    : (times[mid - 1] + times[mid]) / 2
}

export function percentileCycleTime(issues: JiraIssue[], p: number): number | null {
  const times = issues
    .map((i) => i.cycleTimeHours)
    .filter((t): t is number => t !== null)
    .sort((a, b) => a - b)
  if (!times.length) return null
  const idx = Math.ceil((p / 100) * times.length) - 1
  return times[Math.max(0, idx)]
}

export function calcFlowEfficiency(issue: JiraIssue): number | null {
  if (!issue.cycleTimeHours || issue.cycleTimeHours === 0) return null
  const activeTime = issue.cycleTimeHours - issue.blockedDurationHours
  return Math.max(0, activeTime / issue.cycleTimeHours)
}

// ─── Status-wise aggregate time ──────────────────────────────────────────────

export function aggregateTimeInStatus(issues: JiraIssue[]): Record<string, number> {
  const totals: Record<string, number> = {}
  const counts: Record<string, number> = {}

  for (const issue of issues) {
    const timeMap = calcTimeInStatus(issue)
    for (const [status, hours] of Object.entries(timeMap)) {
      totals[status] = (totals[status] ?? 0) + hours
      counts[status] = (counts[status] ?? 0) + 1
    }
  }

  const averages: Record<string, number> = {}
  for (const status of Object.keys(totals)) {
    averages[status] = totals[status] / counts[status]
  }
  return averages
}

export type { StatusTransition }
