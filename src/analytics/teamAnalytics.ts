import type { JiraIssue, JiraUser, TeamMemberMetrics } from '@/models'
import { avgCycleTime } from './changelogParser'

// ─── Workload Distribution ────────────────────────────────────────────────────

export function calcWorkloadDistribution(
  issues: JiraIssue[],
  users: JiraUser[]
): TeamMemberMetrics[] {
  const userMap = new Map<string, JiraIssue[]>()

  for (const user of users) {
    userMap.set(user.accountId, [])
  }

  for (const issue of issues) {
    if (!issue.assignee) continue
    const list = userMap.get(issue.assignee.accountId) ?? []
    list.push(issue)
    userMap.set(issue.assignee.accountId, list)
  }

  const metrics: TeamMemberMetrics[] = []

  for (const user of users) {
    const assigned = userMap.get(user.accountId) ?? []
    const completed = assigned.filter((i) => i.statusCategory === 'Done')
    const inProgress = assigned.filter((i) => i.statusCategory === 'In Progress')
    const totalPoints = assigned.reduce((acc, i) => acc + (i.storyPoints ?? 0), 0)
    const completedPoints = completed.reduce((acc, i) => acc + (i.storyPoints ?? 0), 0)

    // Context switching: unique epics worked per user
    const uniqueEpics = new Set(assigned.map((i) => i.epicKey).filter(Boolean))
    const contextSwitchingScore = Math.min(10, uniqueEpics.size)

    // Utilization: completed points vs total assigned (0–1)
    const utilization = totalPoints > 0 ? completedPoints / totalPoints : 0

    // Throughput: completed issues count
    const throughput = completed.length

    metrics.push({
      user,
      assignedIssues: assigned.length,
      completedIssues: completed.length,
      inProgressIssues: inProgress.length,
      totalPoints,
      completedPoints,
      utilization,
      avgCycleTimeHours: avgCycleTime(assigned),
      contextSwitchingScore,
      throughput,
    })
  }

  return metrics.sort((a, b) => b.assignedIssues - a.assignedIssues)
}

// ─── Workload Imbalance Score ─────────────────────────────────────────────────

/**
 * Measures how evenly distributed work is.
 * Returns 0 (perfectly balanced) to 1 (extremely imbalanced).
 */
export function calcWorkloadImbalanceScore(metrics: TeamMemberMetrics[]): number {
  if (metrics.length < 2) return 0
  const points = metrics.map((m) => m.totalPoints)
  const avg = points.reduce((a, b) => a + b, 0) / points.length
  if (avg === 0) return 0
  const variance =
    points.reduce((acc, p) => acc + Math.pow(p - avg, 2), 0) / points.length
  const stdDev = Math.sqrt(variance)
  return Math.min(1, stdDev / avg)
}

// ─── Overloaded Members ───────────────────────────────────────────────────────

/**
 * Returns members whose workload is > threshold (default: 1.5x average).
 */
export function findOverloadedMembers(
  metrics: TeamMemberMetrics[],
  threshold = 1.5
): TeamMemberMetrics[] {
  const avg =
    metrics.reduce((acc, m) => acc + m.assignedIssues, 0) / (metrics.length || 1)
  return metrics.filter((m) => m.assignedIssues > avg * threshold)
}
