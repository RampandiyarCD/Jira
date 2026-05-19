import type { JiraIssue } from '@/models'
import { format, eachDayOfInterval, subDays } from 'date-fns'
import { getStatusCategory } from '@/services/normalizer'
import { getISOWeekLabel } from '@/lib/utils'

export interface CFDDataPoint {
  date: string
  'To Do': number
  'In Progress': number
  Done: number
}

/**
 * Cumulative Flow Diagram: reconstructs WIP per status category per day
 * by replaying changelog transitions.
 */
export function calcCFD(issues: JiraIssue[], days = 30): CFDDataPoint[] {
  const now = new Date()
  const startDate = subDays(now, days)
  const dateRange = eachDayOfInterval({ start: startDate, end: now })

  return dateRange.map((day) => {
    const dayEnd = new Date(day)
    dayEnd.setHours(23, 59, 59, 999)

    let todo = 0
    let inProgress = 0
    let done = 0

    for (const issue of issues) {
      if (issue.created > dayEnd) continue // not created yet

      // Find last status category as of this day by replaying changelog
      let currentCategory = 'To Do' // default on creation
      for (const entry of issue.changelog) {
        const entryDate = new Date(entry.created)
        if (entryDate > dayEnd) break
        for (const item of entry.items) {
          if (item.field === 'status') {
            // Map status to category using the issue's final statusCategory
            // or infer from common patterns
            const toStr = item.toString ?? ''
            currentCategory = getStatusCategory(toStr)
          }
        }
      }

      // If no changelog transitions, use current statusCategory
      if (issue.changelog.length === 0 || !issue.changelog.some(e => new Date(e.created) <= dayEnd && e.items.some(i => i.field === 'status'))) {
        // Use current status category if issue existed on that day
        if (issue.resolutionDate && issue.resolutionDate <= dayEnd) {
          currentCategory = 'Done'
        } else if (issue.statusCategory === 'In Progress' && issue.created <= dayEnd) {
          currentCategory = 'In Progress'
        } else {
          currentCategory = 'To Do'
        }
      }

      if (currentCategory === 'Done') done++
      else if (currentCategory === 'In Progress') inProgress++
      else todo++
    }

    return {
      date: format(day, 'MMM dd'),
      'To Do': todo,
      'In Progress': inProgress,
      Done: done,
    }
  })
}

// ─── Burndown Chart ─────────────────────────────────────────────────────────

export interface BurndownPoint {
  date: string
  ideal: number
  actual: number
}

/**
 * Sprint burndown: tracks remaining story points day by day.
 */
export function calcBurndown(
  issues: JiraIssue[],
  sprintStart: Date,
  sprintEnd: Date
): BurndownPoint[] {
  const totalPoints = issues.reduce((sum, i) => sum + (i.storyPoints ?? 1), 0)
  const days = eachDayOfInterval({ start: sprintStart, end: sprintEnd })
  const totalDays = days.length

  return days.map((day, idx) => {
    const dayEnd = new Date(day)
    dayEnd.setHours(23, 59, 59, 999)

    // Remaining = total - points completed by this day
    const completedByDay = issues
      .filter((i) => i.resolutionDate && i.resolutionDate <= dayEnd)
      .reduce((sum, i) => sum + (i.storyPoints ?? 1), 0)

    const remaining = totalPoints - completedByDay
    const ideal = totalPoints - (totalPoints / (totalDays - 1)) * idx

    return {
      date: format(day, 'MMM dd'),
      ideal: Math.max(0, Math.round(ideal * 10) / 10),
      actual: day <= new Date() ? Math.max(0, remaining) : (undefined as unknown as number),
    }
  }).map(p => ({ ...p, actual: p.actual ?? (undefined as unknown as number) }))
}

/**
 * Sprint burnup: shows completed vs total scope over time.
 */
export interface BurnupPoint {
  date: string
  scope: number
  completed: number
}

export function calcBurnup(
  issues: JiraIssue[],
  sprintStart: Date,
  sprintEnd: Date
): BurnupPoint[] {
  const days = eachDayOfInterval({ start: sprintStart, end: sprintEnd })

  return days.map((day) => {
    const dayEnd = new Date(day)
    dayEnd.setHours(23, 59, 59, 999)

    if (day > new Date()) {
      return { date: format(day, 'MMM dd'), scope: 0, completed: 0 }
    }

    // Scope = issues that existed in the sprint by this day
    const scopeByDay = issues
      .filter((i) => i.created <= dayEnd)
      .reduce((sum, i) => sum + (i.storyPoints ?? 1), 0)

    const completedByDay = issues
      .filter((i) => i.resolutionDate && i.resolutionDate <= dayEnd)
      .reduce((sum, i) => sum + (i.storyPoints ?? 1), 0)

    return {
      date: format(day, 'MMM dd'),
      scope: scopeByDay,
      completed: completedByDay,
    }
  }).filter(p => p.scope > 0 || p.completed > 0)
}

// ─── Created vs Resolved Trend ──────────────────────────────────────────────

export interface CreatedResolvedPoint {
  period: string
  created: number
  resolved: number
  net: number
}

export function calcCreatedVsResolved(issues: JiraIssue[]): CreatedResolvedPoint[] {
  const weekMap = new Map<string, { created: number; resolved: number }>()

  for (const issue of issues) {
    const createdWeek = getISOWeekLabel(issue.created)
    const entry = weekMap.get(createdWeek) ?? { created: 0, resolved: 0 }
    entry.created++
    weekMap.set(createdWeek, entry)

    if (issue.resolutionDate) {
      const resolvedWeek = getISOWeekLabel(issue.resolutionDate)
      const rEntry = weekMap.get(resolvedWeek) ?? { created: 0, resolved: 0 }
      rEntry.resolved++
      weekMap.set(resolvedWeek, rEntry)
    }
  }

  return Array.from(weekMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([period, { created, resolved }]) => ({
      period,
      created,
      resolved,
      net: created - resolved,
    }))
}


