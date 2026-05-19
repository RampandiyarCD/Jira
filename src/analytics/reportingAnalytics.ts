import type { JiraIssue } from '@/models'
import { differenceInDays, format, startOfWeek } from 'date-fns'

// ─── Defect Analytics ────────────────────────────────────────────────────────

export interface DefectMetrics {
  totalBugs: number
  openBugs: number
  resolvedBugs: number
  bugRatio: number // bugs / total issues
  avgResolutionTimeDays: number
  byPriority: { priority: string; count: number; avgDays: number }[]
  byWeek: { week: string; created: number; resolved: number }[]
  escapeRate: number // bugs found after "Done" → reopened
}

export function calcDefectMetrics(allIssues: JiraIssue[]): DefectMetrics {
  const bugs = allIssues.filter(
    (i) => i.issueType.toLowerCase() === 'bug' || i.issueType.toLowerCase() === 'defect'
  )

  const openBugs = bugs.filter((i) => i.statusCategory !== 'Done')
  const resolvedBugs = bugs.filter((i) => i.statusCategory === 'Done')

  const avgResolutionTimeDays = resolvedBugs.length
    ? resolvedBugs.reduce((sum, b) => {
        const resolved = b.resolutionDate ?? b.updated
        return sum + differenceInDays(resolved, b.created)
      }, 0) / resolvedBugs.length
    : 0

  // By priority
  const priorityMap = new Map<string, { count: number; totalDays: number }>()
  for (const bug of bugs) {
    const p = bug.priority || 'Unknown'
    const entry = priorityMap.get(p) ?? { count: 0, totalDays: 0 }
    entry.count++
    if (bug.resolutionDate) {
      entry.totalDays += differenceInDays(bug.resolutionDate, bug.created)
    }
    priorityMap.set(p, entry)
  }

  const byPriority = Array.from(priorityMap.entries())
    .map(([priority, { count, totalDays }]) => ({
      priority,
      count,
      avgDays: count > 0 ? Math.round(totalDays / count) : 0,
    }))
    .sort((a, b) => b.count - a.count)

  // By week
  const weekMap = new Map<string, { created: number; resolved: number }>()
  for (const bug of bugs) {
    const week = format(startOfWeek(bug.created), 'MMM dd')
    const entry = weekMap.get(week) ?? { created: 0, resolved: 0 }
    entry.created++
    weekMap.set(week, entry)

    if (bug.resolutionDate) {
      const rWeek = format(startOfWeek(bug.resolutionDate), 'MMM dd')
      const rEntry = weekMap.get(rWeek) ?? { created: 0, resolved: 0 }
      rEntry.resolved++
      weekMap.set(rWeek, rEntry)
    }
  }

  const byWeek = Array.from(weekMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([week, data]) => ({ week, ...data }))

  // Escape rate: bugs with reopen count > 0
  const escaped = bugs.filter((b) => b.reopenCount > 0).length
  const escapeRate = bugs.length > 0 ? escaped / bugs.length : 0

  return {
    totalBugs: bugs.length,
    openBugs: openBugs.length,
    resolvedBugs: resolvedBugs.length,
    bugRatio: allIssues.length > 0 ? bugs.length / allIssues.length : 0,
    avgResolutionTimeDays,
    byPriority,
    byWeek,
    escapeRate,
  }
}

// ─── Issue Aging ─────────────────────────────────────────────────────────────

export interface AgingBucket {
  label: string
  count: number
  issues: { key: string; summary: string; assignee: string; days: number; priority: string; epic: string }[]
}

export function calcIssueAging(issues: JiraIssue[]): AgingBucket[] {
  const open = issues.filter((i) => i.statusCategory !== 'Done')
  const now = new Date()

  const buckets: AgingBucket[] = [
    { label: '0–7 days', count: 0, issues: [] },
    { label: '8–14 days', count: 0, issues: [] },
    { label: '15–30 days', count: 0, issues: [] },
    { label: '31–60 days', count: 0, issues: [] },
    { label: '60+ days', count: 0, issues: [] },
  ]

  for (const issue of open) {
    const days = differenceInDays(now, issue.created)
    const item = {
      key: issue.key,
      summary: issue.summary,
      assignee: issue.assignee?.displayName ?? 'Unassigned',
      days,
      priority: issue.priority,
      epic: issue.epicName ?? '—',
    }

    if (days <= 7) { buckets[0].count++; buckets[0].issues.push(item) }
    else if (days <= 14) { buckets[1].count++; buckets[1].issues.push(item) }
    else if (days <= 30) { buckets[2].count++; buckets[2].issues.push(item) }
    else if (days <= 60) { buckets[3].count++; buckets[3].issues.push(item) }
    else { buckets[4].count++; buckets[4].issues.push(item) }
  }

  return buckets
}

// ─── Resolution Time Trend ──────────────────────────────────────────────────

export interface ResolutionTrendPoint {
  week: string
  avgDays: number
  count: number
}

export function calcResolutionTimeTrend(issues: JiraIssue[]): ResolutionTrendPoint[] {
  const resolved = issues.filter((i) => i.statusCategory === 'Done' && i.resolutionDate)

  const weekMap = new Map<string, { totalDays: number; count: number }>()
  for (const issue of resolved) {
    const week = format(startOfWeek(issue.resolutionDate!), 'MMM dd')
    const days = differenceInDays(issue.resolutionDate!, issue.created)
    const entry = weekMap.get(week) ?? { totalDays: 0, count: 0 }
    entry.totalDays += days
    entry.count++
    weekMap.set(week, entry)
  }

  return Array.from(weekMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([week, { totalDays, count }]) => ({
      week,
      avgDays: Math.round((totalDays / count) * 10) / 10,
      count,
    }))
}

// ─── Label / Component Analysis ─────────────────────────────────────────────

export interface LabelStats {
  name: string
  total: number
  open: number
  done: number
  avgCycleTimeDays: number
}

function calcTagGroupAnalysis(issues: JiraIssue[], getTags: (i: JiraIssue) => string[]): LabelStats[] {
  const map = new Map<string, JiraIssue[]>()
  for (const issue of issues) {
    for (const tag of getTags(issue)) {
      const list = map.get(tag) ?? []
      list.push(issue)
      map.set(tag, list)
    }
  }

  return Array.from(map.entries())
    .map(([name, items]) => ({
      name,
      total: items.length,
      open: items.filter((i) => i.statusCategory !== 'Done').length,
      done: items.filter((i) => i.statusCategory === 'Done').length,
      avgCycleTimeDays:
        items.filter((i) => i.cycleTimeHours !== null).length > 0
          ? items
              .filter((i) => i.cycleTimeHours !== null)
              .reduce((s, i) => s + i.cycleTimeHours!, 0) /
            items.filter((i) => i.cycleTimeHours !== null).length /
            24
          : 0,
    }))
    .sort((a, b) => b.total - a.total)
}

export const calcLabelAnalysis = (issues: JiraIssue[]): LabelStats[] =>
  calcTagGroupAnalysis(issues, (i) => i.labels)

export const calcComponentAnalysis = (issues: JiraIssue[]): LabelStats[] =>
  calcTagGroupAnalysis(issues, (i) => i.components)

// ─── SLA Tracking ───────────────────────────────────────────────────────────

export interface SLAMetrics {
  totalIssues: number
  withinSLA: number
  breached: number
  breachRate: number
  avgResolutionDays: number
  byPriority: { priority: string; target: number; avg: number; breached: number; total: number }[]
}

const DEFAULT_SLA_DAYS: Record<string, number> = {
  Highest: 1,
  High: 3,
  Medium: 7,
  Low: 14,
  Lowest: 30,
}

export function calcSLAMetrics(issues: JiraIssue[], slaTargets = DEFAULT_SLA_DAYS): SLAMetrics {
  const resolved = issues.filter((i) => i.statusCategory === 'Done' && i.resolutionDate)

  let breached = 0
  const priorityMap = new Map<string, { total: number; breached: number; totalDays: number }>()

  for (const issue of resolved) {
    const days = differenceInDays(issue.resolutionDate!, issue.created)
    const target = slaTargets[issue.priority] ?? 14
    if (days > target) breached++

    const p = issue.priority || 'Unknown'
    const entry = priorityMap.get(p) ?? { total: 0, breached: 0, totalDays: 0 }
    entry.total++
    entry.totalDays += days
    if (days > target) entry.breached++
    priorityMap.set(p, entry)
  }

  const avgResolutionDays = resolved.length
    ? resolved.reduce((s, i) => s + differenceInDays(i.resolutionDate!, i.created), 0) / resolved.length
    : 0

  const byPriority = Array.from(priorityMap.entries()).map(([priority, data]) => ({
    priority,
    target: slaTargets[priority] ?? 14,
    avg: data.total > 0 ? Math.round((data.totalDays / data.total) * 10) / 10 : 0,
    breached: data.breached,
    total: data.total,
  }))

  return {
    totalIssues: resolved.length,
    withinSLA: resolved.length - breached,
    breached,
    breachRate: resolved.length > 0 ? breached / resolved.length : 0,
    avgResolutionDays: Math.round(avgResolutionDays * 10) / 10,
    byPriority,
  }
}
