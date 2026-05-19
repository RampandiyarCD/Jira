import type { JiraIssue, Epic, EpicMetrics, SprintMetrics } from '@/models'
import { differenceInDays } from 'date-fns'
import { movingAverageVelocity } from './sprintAnalytics'

// ─── Shared Helpers ───────────────────────────────────────────────────────────

export function sumStoryPoints(issues: JiraIssue[]): number {
  return issues.reduce((acc, i) => acc + (i.storyPoints ?? 0), 0)
}

export function calcRemainingPoints(issues: JiraIssue[]): number {
  return sumStoryPoints(issues.filter((i) => i.statusCategory !== 'Done'))
}

function calcAvgAgeDays(issues: JiraIssue[]): number {
  const incomplete = issues.filter((i) => i.statusCategory !== 'Done')
  if (!incomplete.length) return 0
  return (
    incomplete.reduce((acc, i) => acc + differenceInDays(new Date(), i.created), 0) /
    incomplete.length
  )
}

// ─── Epic Health Score (0–100) ────────────────────────────────────────────────

export function calcEpicHealthScore(
  _epic: Epic,
  issues: JiraIssue[],
  sprintMetrics: SprintMetrics[]
): number {
  if (!issues.length) return 50

  const completed = issues.filter((i) => i.statusCategory === 'Done')
  const completionPct = completed.length / issues.length

  // Progress: 0–40 pts
  const progressScore = completionPct * 40

  // No blockers: 0–25 pts
  const blockerRatio = issues.filter((i) => i.blockers.length > 0).length / issues.length
  const blockerScore = Math.max(0, 25 - blockerRatio * 50)

  // Low aging: 0–20 pts (avg age of incomplete issues)
  const avgAge = calcAvgAgeDays(issues)
  const agingScore = Math.max(0, 20 - avgAge / 7) // 7 days = 0 score deduction

  // Velocity stability: 0–15 pts
  const velocityStabilityScore = sprintMetrics.length >= 2 ? 10 : 5

  return Math.round(Math.min(100, progressScore + blockerScore + agingScore + velocityStabilityScore))
}

// ─── Delivery Risk ────────────────────────────────────────────────────────────

export function calcDeliveryDelayRisk(
  epic: Epic,
  issues: JiraIssue[],
  avgVelocity: number
): 'Low' | 'Medium' | 'High' | 'Critical' {
  if (epic.done) return 'Low'

  const incomplete = issues.filter((i) => i.statusCategory !== 'Done')
  if (!incomplete.length) return 'Low'

  const remainingPoints = calcRemainingPoints(issues)
  const blockerCount = incomplete.filter((i) => i.blockers.length > 0).length
  const blockerRatio = blockerCount / incomplete.length

  const avgAge = calcAvgAgeDays(issues)

  let riskScore = 0

  // Velocity risk
  if (avgVelocity === 0) riskScore += 40
  else {
    const sprintsNeeded = remainingPoints / avgVelocity
    if (sprintsNeeded > 6) riskScore += 30
    else if (sprintsNeeded > 3) riskScore += 15
  }

  // Blocker risk
  if (blockerRatio > 0.3) riskScore += 30
  else if (blockerRatio > 0.1) riskScore += 15

  // Aging risk
  if (avgAge > 45) riskScore += 20
  else if (avgAge > 21) riskScore += 10

  if (riskScore >= 60) return 'Critical'
  if (riskScore >= 40) return 'High'
  if (riskScore >= 20) return 'Medium'
  return 'Low'
}

// ─── Completion Confidence ────────────────────────────────────────────────────

export function calcCompletionConfidence(
  issues: JiraIssue[],
  avgVelocity: number
): number {
  if (!issues.length) return 0

  const completed = issues.filter((i) => i.statusCategory === 'Done')
  const basePct = completed.length / issues.length

  // If we have velocity, factor in velocity consistency
  if (avgVelocity > 0) {
    const remainingPoints = calcRemainingPoints(issues)
    // If remaining is small relative to velocity, high confidence
    const velocityFactor = Math.min(1, avgVelocity / (remainingPoints + 1))
    return Math.round((basePct * 0.6 + velocityFactor * 0.4) * 100)
  }

  return Math.round(basePct * 100)
}

// ─── Estimated Completion Date ────────────────────────────────────────────────

export function estimateCompletionDate(
  issues: JiraIssue[],
  avgVelocity: number,
  sprintLengthDays = 14
): Date | null {
  const remainingPoints = calcRemainingPoints(issues)

  if (remainingPoints === 0) return new Date()
  if (avgVelocity <= 0) return null

  const sprintsNeeded = remainingPoints / avgVelocity
  const daysNeeded = sprintsNeeded * sprintLengthDays
  const date = new Date()
  date.setDate(date.getDate() + daysNeeded)
  return date
}

// ─── Full Epic Metrics ────────────────────────────────────────────────────────

export function calcEpicMetrics(
  epic: Epic,
  issues: JiraIssue[],
  sprintMetrics: SprintMetrics[]
): EpicMetrics {
  const completed = issues.filter((i) => i.statusCategory === 'Done')
  const totalPoints = sumStoryPoints(issues)
  const completedPoints = sumStoryPoints(completed)
  const avgVelocity = movingAverageVelocity(sprintMetrics, 3)
  const blockerCount = issues.filter((i) => i.blockers.length > 0).length
  const avgAgeDays = calcAvgAgeDays(issues)

  return {
    epic,
    totalIssues: issues.length,
    completedIssues: completed.length,
    totalPoints,
    completedPoints,
    completionPercent: issues.length > 0 ? (completed.length / issues.length) * 100 : 0,
    healthScore: calcEpicHealthScore(epic, issues, sprintMetrics),
    deliveryRisk: calcDeliveryDelayRisk(epic, issues, avgVelocity),
    completionConfidence: calcCompletionConfidence(issues, avgVelocity),
    avgAgeDays,
    blockerCount,
    estimatedCompletionDate: estimateCompletionDate(issues, avgVelocity),
  }
}
