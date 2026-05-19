import type { SprintMetrics, JiraIssue, Epic } from '@/models'
import { movingAverageVelocity, forecastSprintsToComplete, getClosedSprintsSorted } from './sprintAnalytics'
import { calcRemainingPoints } from './epicAnalytics'
import { addDays } from 'date-fns'

// ─── Velocity Forecast ────────────────────────────────────────────────────────

export interface VelocityForecast {
  movingAvg: number
  pessimistic: number // -20%
  optimistic: number  // +20%
  sprintsToCompleteBacklog: number | null
  estimatedCompletionDate: Date | null
}

export function forecastVelocity(
  sprintMetrics: SprintMetrics[],
  backlogPoints: number,
  sprintLengthDays = 14,
  window = 3
): VelocityForecast {
  const movingAvg = movingAverageVelocity(sprintMetrics, window)
  const pessimistic = movingAvg * 0.8
  const optimistic = movingAvg * 1.2

  const sprintsNeeded = forecastSprintsToComplete(backlogPoints, movingAvg)
  const estimatedCompletionDate =
    sprintsNeeded !== null
      ? addDays(new Date(), sprintsNeeded * sprintLengthDays)
      : null

  return {
    movingAvg,
    pessimistic,
    optimistic,
    sprintsToCompleteBacklog: sprintsNeeded,
    estimatedCompletionDate,
  }
}

// ─── Release Risk Prediction ──────────────────────────────────────────────────

export interface ReleaseRiskPrediction {
  riskLevel: 'Low' | 'Medium' | 'High' | 'Critical'
  riskScore: number
  factors: string[]
  estimatedCompletionDate: Date | null
}

export function predictReleaseRisk(
  _epics: Epic[],
  issues: JiraIssue[],
  sprintMetrics: SprintMetrics[],
  targetDate?: Date
): ReleaseRiskPrediction {
  const factors: string[] = []
  let riskScore = 0

  const blockers = issues.filter((i) => i.blockers.length > 0)
  const avgVelocity = movingAverageVelocity(sprintMetrics, 3)
  const remainingPoints = calcRemainingPoints(issues)

  // Velocity risk
  if (avgVelocity === 0) {
    riskScore += 40
    factors.push('No velocity data available — cannot predict completion')
  } else {
    const sprintsNeeded = remainingPoints / avgVelocity
    if (sprintsNeeded > 8) {
      riskScore += 35
      factors.push(`${Math.round(sprintsNeeded)} sprints needed to complete backlog`)
    } else if (sprintsNeeded > 4) {
      riskScore += 20
      factors.push(`${Math.round(sprintsNeeded)} sprints needed — moderate timeline`)
    }
  }

  // Blocker risk
  const blockerPct = issues.length > 0 ? blockers.length / issues.length : 0
  if (blockerPct > 0.2) {
    riskScore += 25
    factors.push(`${Math.round(blockerPct * 100)}% of issues have blockers`)
  } else if (blockerPct > 0.1) {
    riskScore += 12
    factors.push(`${Math.round(blockerPct * 100)}% of issues blocked`)
  }

  // Velocity trend risk (declining)
  const closed = getClosedSprintsSorted(sprintMetrics)

  if (closed.length >= 3) {
    const recent = closed.slice(-3).map((sm) => sm.completedPoints)
    const isDecline = recent[0] > recent[1] && recent[1] > recent[2]
    if (isDecline) {
      riskScore += 15
      factors.push('Velocity has been declining over last 3 sprints')
    }
  }

  // Spillover risk
  const avgSpillover =
    closed.length > 0
      ? closed.reduce((acc, sm) => acc + sm.spilloverRate, 0) / closed.length
      : 0
  if (avgSpillover > 0.4) {
    riskScore += 15
    factors.push(`High average spillover rate: ${Math.round(avgSpillover * 100)}%`)
  }

  // Target date risk
  const sprintsNeeded = forecastSprintsToComplete(remainingPoints, avgVelocity)
  const estimatedCompletionDate =
    sprintsNeeded !== null ? addDays(new Date(), sprintsNeeded * 14) : null

  if (targetDate && estimatedCompletionDate && estimatedCompletionDate > targetDate) {
    riskScore += 20
    const daysLate = Math.round(
      (estimatedCompletionDate.getTime() - targetDate.getTime()) / (1000 * 60 * 60 * 24)
    )
    factors.push(`Estimated to finish ${daysLate} days after target date`)
  }

  let riskLevel: ReleaseRiskPrediction['riskLevel']
  if (riskScore >= 70) riskLevel = 'Critical'
  else if (riskScore >= 45) riskLevel = 'High'
  else if (riskScore >= 20) riskLevel = 'Medium'
  else riskLevel = 'Low'

  return {
    riskLevel,
    riskScore: Math.min(100, riskScore),
    factors,
    estimatedCompletionDate,
  }
}

// ─── Overload Forecast ────────────────────────────────────────────────────────

export interface OverloadForecast {
  isAtRisk: boolean
  weeksUntilOverload: number | null
  backlogGrowthRate: number
  recommendation: string
}

export function forecastTeamOverload(
  sprintMetrics: SprintMetrics[],
  currentBacklogPoints: number
): OverloadForecast {
  const closed = sprintMetrics
    .filter((sm) => sm.sprint.state === 'closed')
    .slice(-5)

  if (closed.length < 2) {
    return {
      isAtRisk: false,
      weeksUntilOverload: null,
      backlogGrowthRate: 0,
      recommendation: 'Insufficient data for overload prediction',
    }
  }

  // Calculate backlog growth: scope added vs completed
  const avgAdded = closed.reduce((acc, sm) => acc + sm.addedPoints, 0) / closed.length
  const avgCompleted = closed.reduce((acc, sm) => acc + sm.completedPoints, 0) / closed.length
  const netGrowthPerSprint = avgAdded - avgCompleted

  if (netGrowthPerSprint <= 0) {
    return {
      isAtRisk: false,
      weeksUntilOverload: null,
      backlogGrowthRate: netGrowthPerSprint,
      recommendation: 'Team is keeping up with the backlog — no overload risk',
    }
  }

  // Weeks until backlog doubles
  const sprintLengthWeeks = 2
  const sprintsToDouble = currentBacklogPoints / netGrowthPerSprint
  const weeksUntilOverload = Math.round(sprintsToDouble * sprintLengthWeeks)

  return {
    isAtRisk: weeksUntilOverload < 12,
    weeksUntilOverload,
    backlogGrowthRate: netGrowthPerSprint,
    recommendation:
      weeksUntilOverload < 6
        ? 'Critical: Reduce scope or increase capacity immediately'
        : weeksUntilOverload < 12
        ? 'Warning: Backlog growing faster than team velocity'
        : 'Monitor: Slight growth trend in backlog',
  }
}
