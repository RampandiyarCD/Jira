import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import type { JiraIssue, Epic } from '@/models'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// ─── ISO Week Label ───────────────────────────────────────────────────────────

/**
 * Returns an ISO week label like "2024-W03" for a given date.
 * Used for grouping issues/events by calendar week.
 */
export function getISOWeekLabel(date: Date): string {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7))
  const week1 = new Date(d.getFullYear(), 0, 4)
  const weekNum =
    1 +
    Math.round(
      ((d.getTime() - week1.getTime()) / 86400000 - 3 + ((week1.getDay() + 6) % 7)) / 7
    )
  return `${d.getFullYear()}-W${String(weekNum).padStart(2, '0')}`
}

// ─── GroupBy ──────────────────────────────────────────────────────────────────

export function groupBy<T>(arr: T[], key: (item: T) => string): Record<string, T[]> {
  return arr.reduce<Record<string, T[]>>((acc, item) => {
    const k = key(item)
    ;(acc[k] ??= []).push(item)
    return acc
  }, {})
}

// ─── Health Score Color ───────────────────────────────────────────────────────

export function healthScoreColor(score: number): string {
  if (score >= 70) return 'text-green-600'
  if (score >= 40) return 'text-yellow-600'
  return 'text-red-600'
}

// ─── Derive Epics from Issues ─────────────────────────────────────────────────

/**
 * Derives a deduplicated list of epics from a flat issue array.
 * Used when the epics API hasn't been called but epicKey/epicName are present.
 */
export function deriveEpicsFromIssues(issues: JiraIssue[]): Epic[] {
  const map = new Map<string, Epic>()
  for (const issue of issues) {
    if (!issue.epicKey || map.has(issue.epicKey)) continue
    map.set(issue.epicKey, {
      id: issue.epicKey,
      key: issue.epicKey,
      name: issue.epicName ?? issue.epicKey,
      summary: issue.epicName ?? issue.epicKey,
      status: 'In Progress',
      done: false,
    })
  }
  return Array.from(map.values())
}

