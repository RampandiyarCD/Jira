import type { JiraIssue, FlowMetrics } from '@/models'
import {
  avgCycleTime,
  medianCycleTime,
  percentileCycleTime,
  calcTimeInStatus,
  aggregateTimeInStatus,
  calcFlowEfficiency,
} from './changelogParser'
import { getISOWeekLabel } from '@/lib/utils'

// ─── Full Flow Metrics ────────────────────────────────────────────────────────

export function calcFlowMetrics(issues: JiraIssue[]): FlowMetrics {
  const completed = issues.filter((i) => i.statusCategory === 'Done')

  const avgLeadTime = completed.length
    ? completed.reduce((acc, i) => acc + (i.leadTimeHours ?? 0), 0) / completed.length
    : 0

  const flowEfficiencies = completed
    .map((i) => calcFlowEfficiency(i))
    .filter((v): v is number => v !== null)

  const avgFlowEfficiency =
    flowEfficiencies.length > 0
      ? flowEfficiencies.reduce((a, b) => a + b, 0) / flowEfficiencies.length
      : 0

  // Throughput per week (completed issues / weeks of data)
  const dates = completed.map((i) => i.resolutionDate?.getTime() ?? i.updated.getTime())
  const minDate = Math.min(...dates)
  const maxDate = Math.max(...dates)
  const weeksSpan = Math.max(1, (maxDate - minDate) / (1000 * 60 * 60 * 24 * 7))
  const throughputPerWeek = completed.length / weeksSpan

  return {
    avgCycleTimeHours: avgCycleTime(issues) ?? 0,
    medianCycleTimeHours: medianCycleTime(issues) ?? 0,
    p85CycleTimeHours: percentileCycleTime(issues, 85) ?? 0,
    avgLeadTimeHours: avgLeadTime,
    flowEfficiency: avgFlowEfficiency,
    throughputPerWeek,
    timeInStatusHours: aggregateTimeInStatus(issues),
  }
}

// ─── Cycle Time Histogram ─────────────────────────────────────────────────────

export interface CycleTimeBucket {
  label: string
  count: number
  minHours: number
  maxHours: number
}

export function calcCycleTimeHistogram(issues: JiraIssue[]): CycleTimeBucket[] {
  const buckets: CycleTimeBucket[] = [
    { label: '0–1 day', count: 0, minHours: 0, maxHours: 24 },
    { label: '1–3 days', count: 0, minHours: 24, maxHours: 72 },
    { label: '3–7 days', count: 0, minHours: 72, maxHours: 168 },
    { label: '1–2 weeks', count: 0, minHours: 168, maxHours: 336 },
    { label: '2–4 weeks', count: 0, minHours: 336, maxHours: 672 },
    { label: '4+ weeks', count: 0, minHours: 672, maxHours: Infinity },
  ]

  for (const issue of issues) {
    if (issue.cycleTimeHours === null) continue
    const h = issue.cycleTimeHours
    const bucket = buckets.find((b) => h >= b.minHours && h < b.maxHours)
    if (bucket) bucket.count++
  }

  return buckets
}

// ─── Cycle Time Trend ─────────────────────────────────────────────────────────

export interface CycleTimeTrendPoint {
  period: string
  avgCycleTimeDays: number
  medianCycleTimeDays: number
  count: number
}

/**
 * Groups issues by week and computes cycle time trend.
 */
export function calcCycleTimeTrend(issues: JiraIssue[]): CycleTimeTrendPoint[] {
  const completed = issues.filter(
    (i) => i.statusCategory === 'Done' && i.cycleTimeHours !== null
  )

  if (!completed.length) return []

  // Group by ISO week
  const weekMap = new Map<string, JiraIssue[]>()

  for (const issue of completed) {
    const date = issue.resolutionDate ?? issue.updated
    const week = getISOWeekLabel(date)
    const list = weekMap.get(week) ?? []
    list.push(issue)
    weekMap.set(week, list)
  }

  return Array.from(weekMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([period, weekIssues]) => ({
      period,
      avgCycleTimeDays: (avgCycleTime(weekIssues) ?? 0) / 24,
      medianCycleTimeDays: (medianCycleTime(weekIssues) ?? 0) / 24,
      count: weekIssues.length,
    }))
}


// ─── Queue Time ───────────────────────────────────────────────────────────────

export interface QueueTimeByStatus {
  status: string
  avgHours: number
  totalHours: number
  issueCount: number
}

export function calcQueueTimeByStatus(issues: JiraIssue[]): QueueTimeByStatus[] {
  const totals: Record<string, { total: number; count: number }> = {}

  for (const issue of issues) {
    const timeMap = calcTimeInStatus(issue)
    for (const [status, hours] of Object.entries(timeMap)) {
      if (!totals[status]) totals[status] = { total: 0, count: 0 }
      totals[status].total += hours
      totals[status].count++
    }
  }

  return Object.entries(totals)
    .map(([status, { total, count }]) => ({
      status,
      avgHours: total / count,
      totalHours: total,
      issueCount: count,
    }))
    .sort((a, b) => b.avgHours - a.avgHours)
}
