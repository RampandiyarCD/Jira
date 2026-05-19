import type {
  JiraIssue,
  JiraUser,
  ChangelogEntry,
  ChangelogItem,
  StatusTransition,
  Sprint,
  Board,
} from '@/models'
import type { RawIssue } from './jiraService'

// ─── Status Category Detection ───────────────────────────────────────────────

export const DONE_STATUSES = new Set(['done', 'closed', 'resolved', 'complete', 'completed'])
export const IN_PROGRESS_STATUSES = new Set([
  'in progress',
  'in review',
  'in development',
  'development',
  'review',
  'testing',
  'qa',
  'staging',
])

export function getStatusCategory(
  status: string,
  categoryName?: string
): 'To Do' | 'In Progress' | 'Done' {
  if (categoryName) {
    if (categoryName.toLowerCase().includes('done')) return 'Done'
    if (categoryName.toLowerCase().includes('progress')) return 'In Progress'
    return 'To Do'
  }
  const lower = status.toLowerCase()
  if (DONE_STATUSES.has(lower)) return 'Done'
  if (IN_PROGRESS_STATUSES.has(lower)) return 'In Progress'
  return 'To Do'
}

// ─── Story Points Field Detection ────────────────────────────────────────────

export const STORY_POINT_FIELDS = [
  'story_points',
  'customfield_10016',
  'customfield_10028',
  'customfield_10034',
  'customfield_10004',
  'storyPoints',
]

export function extractStoryPoints(fields: Record<string, unknown>): number | null {
  for (const field of STORY_POINT_FIELDS) {
    const val = fields[field]
    if (val !== null && val !== undefined && typeof val === 'number') {
      return val
    }
  }
  return null
}

// ─── User Normalization ───────────────────────────────────────────────────────

export function normalizeUser(raw: unknown): JiraUser | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  return {
    accountId: (r.accountId as string) ?? '',
    displayName: (r.displayName as string) ?? 'Unknown',
    emailAddress: r.emailAddress as string | undefined,
    avatarUrls: r.avatarUrls as Record<string, string> | undefined,
    active: (r.active as boolean) ?? true,
  }
}

// ─── Changelog Normalization ──────────────────────────────────────────────────

export function normalizeChangelog(raw: RawIssue['changelog']): ChangelogEntry[] {
  if (!raw?.histories) return []
  return raw.histories.map((h) => ({
    id: h.id,
    created: h.created,
    author: normalizeUser(h.author) ?? {
      accountId: '',
      displayName: 'Unknown',
      active: true,
    },
    items: (h.items as Array<Record<string, unknown>>).map(
      (item): ChangelogItem => ({
        field: (item.field as string) ?? '',
        fieldtype: (item.fieldtype as string) ?? '',
        from: (item.from as string | null) ?? null,
        fromString: (item.fromString as string | null) ?? null,
        to: (item.to as string | null) ?? null,
        toString: (item.toString as unknown as string | null) ?? null,
      })
    ),
  }))
}

// ─── Sprint Fields ────────────────────────────────────────────────────────────

const SPRINT_FIELDS = ['customfield_10008', 'customfield_10020', 'sprint']

function extractSprintIds(fields: Record<string, unknown>): number[] {
  for (const field of SPRINT_FIELDS) {
    const val = fields[field]
    if (!val) continue
    const arr = Array.isArray(val) ? val : [val]
    const ids: number[] = []
    for (const s of arr) {
      if (typeof s === 'object' && s !== null) {
        const id = (s as Record<string, unknown>).id
        if (typeof id === 'number') ids.push(id)
      } else if (typeof s === 'string') {
        // Parse "com.atlassian.greenhopper.service.sprint.Sprint@xxx[id=123,...]"
        const match = s.match(/id=(\d+)/)
        if (match) ids.push(Number(match[1]))
      }
    }
    if (ids.length > 0) return ids
  }
  return []
}

// ─── Status Transitions ───────────────────────────────────────────────────────

export function extractStatusTransitions(changelog: ChangelogEntry[]): StatusTransition[] {
  const transitions: StatusTransition[] = []
  const statusHistory = changelog
    .filter((entry) => entry.items.some((item) => item.field === 'status'))
    .sort((a, b) => new Date(a.created).getTime() - new Date(b.created).getTime())

  for (let i = 0; i < statusHistory.length; i++) {
    const entry = statusHistory[i]
    const statusItem = entry.items.find((item) => item.field === 'status')
    if (!statusItem) continue

    const currentDate = new Date(entry.created)
    const nextDate = i + 1 < statusHistory.length
      ? new Date(statusHistory[i + 1].created)
      : new Date()

    transitions.push({
      fromStatus: statusItem.fromString ?? 'Unknown',
      toStatus: statusItem.toString ?? 'Unknown',
      timestamp: currentDate,
      durationMs: nextDate.getTime() - currentDate.getTime(),
    })
  }

  return transitions
}

// ─── Epic Fields ──────────────────────────────────────────────────────────────

const EPIC_LINK_FIELDS = ['customfield_10014', 'customfield_10008', 'parent']

function extractEpicKey(fields: Record<string, unknown>): string | null {
  for (const field of EPIC_LINK_FIELDS) {
    const val = fields[field]
    if (!val) continue
    if (typeof val === 'string' && val.includes('-')) return val
    if (typeof val === 'object' && val !== null) {
      const obj = val as Record<string, unknown>
      // Parent issue typed as Epic
      if (obj.key && typeof obj.key === 'string') {
        const typeObj = (obj.fields as Record<string, unknown>)?.issuetype
        if (
          typeObj &&
          typeof typeObj === 'object' &&
          (typeObj as Record<string, unknown>).name === 'Epic'
        ) {
          return obj.key as string
        }
        // fallback: return parent key
        return obj.key as string
      }
    }
  }
  return null
}

function extractEpicName(fields: Record<string, unknown>): string | null {
  // Check parent field for epic name
  const parent = fields.parent
  if (parent && typeof parent === 'object' && parent !== null) {
    const parentObj = parent as Record<string, unknown>
    
    // Parent object might have fields directly or in a fields property
    const parentFields = (parentObj.fields as Record<string, unknown> | undefined) || parentObj
    
    if (parentFields) {
      // Check if parent is Epic type
      const issuetypeObj = parentFields.issuetype as Record<string, unknown> | undefined
      if (issuetypeObj?.name === 'Epic') {
        const summary = parentFields.summary as string | undefined
        if (summary) return summary
        
        // Fallback: use parent key if summary not available
        const key = parentObj.key as string | undefined
        if (key) return key
      }
    }
  }
  
  // Check epic link custom fields (they might contain epic data)
  for (const field of ['customfield_10014', 'customfield_10008']) {
    const val = fields[field]
    if (val && typeof val === 'object' && val !== null) {
      const obj = val as Record<string, unknown>
      // If it's a string, it's just the epic key
      if (typeof val === 'string') {
        return val
      }
      // If it's an object with fields
      const objFields = obj.fields as Record<string, unknown> | undefined
      if (objFields) {
        const summary = objFields.summary as string | undefined
        if (summary) return summary
      }
      // Fallback to key
      const key = obj.key as string | undefined
      if (key) return key
    }
  }
  
  return null
}

// ─── Blocker Detection ────────────────────────────────────────────────────────

function extractBlockers(fields: Record<string, unknown>): string[] {
  const links = fields.issuelinks as Array<Record<string, unknown>> | undefined
  if (!links) return []
  return links
    .filter((link) => {
      const typeObj = link.type as Record<string, unknown> | undefined
      const name = (typeObj?.name as string ?? '').toLowerCase()
      return name.includes('block') && link.inwardIssue
    })
    .map((link) => (link.inwardIssue as Record<string, unknown>).key as string)
}

// ─── Main Issue Normalizer ────────────────────────────────────────────────────

export function normalizeIssue(raw: RawIssue): JiraIssue {
  const fields = raw.fields
  const changelog = normalizeChangelog(raw.changelog)
  const transitions = extractStatusTransitions(changelog)

  const statusObj = fields.status as Record<string, unknown> | undefined
  const statusName = (statusObj?.name as string) ?? 'Unknown'
  const statusCategoryObj = statusObj?.statusCategory as Record<string, unknown> | undefined
  const statusCategoryName = statusCategoryObj?.name as string | undefined

  const epicKey = extractEpicKey(fields)
  const epicName = extractEpicName(fields)

  // Calculate reopen count
  const reopenCount = changelog.filter((entry) =>
    entry.items.some(
      (item) =>
        item.field === 'status' &&
        (item.fromString?.toLowerCase().includes('done') ||
          item.fromString?.toLowerCase().includes('closed') ||
          item.fromString?.toLowerCase().includes('resolved')) &&
        !item.toString?.toLowerCase().includes('done')
    )
  ).length

  return {
    id: raw.id,
    key: raw.key,
    summary: (fields.summary as string) ?? '',
    issueType: ((fields.issuetype as Record<string, unknown>)?.name as string) ?? 'Unknown',
    status: statusName,
    statusCategory: getStatusCategory(statusName, statusCategoryName),
    priority: ((fields.priority as Record<string, unknown>)?.name as string) ?? 'Medium',
    assignee: normalizeUser(fields.assignee),
    reporter: normalizeUser(fields.reporter),
    created: new Date(fields.created as string),
    updated: new Date(fields.updated as string),
    resolutionDate: fields.resolutiondate ? new Date(fields.resolutiondate as string) : null,
    storyPoints: extractStoryPoints(fields),
    epicKey,
    epicName,
    parentKey: ((fields.parent as Record<string, unknown> | null)?.key as string) ?? null,
    sprintIds: extractSprintIds(fields),
    labels: (fields.labels as string[]) ?? [],
    components: ((fields.components as Array<Record<string, unknown>>) ?? []).map(
      (c) => c.name as string
    ),
    blockers: extractBlockers(fields),
    changelog,
    transitions,
    cycleTimeHours: null, // computed by changelogParser
    leadTimeHours: null, // computed by changelogParser
    blockedDurationHours: 0, // computed by changelogParser
    isSpillover: false, // computed by changelogParser
    spilloverCount: 0,
    reopenCount,
    raw: fields,
  }
}

// ─── Sprint / Epic / Board Normalizers ───────────────────────────────────────

export function normalizeSprint(raw: Record<string, unknown>): Sprint {
  return {
    id: raw.id as number,
    name: raw.name as string,
    state: (raw.state as Sprint['state']) ?? 'future',
    startDate: raw.startDate ? new Date(raw.startDate as string) : null,
    endDate: raw.endDate ? new Date(raw.endDate as string) : null,
    completeDate: raw.completeDate ? new Date(raw.completeDate as string) : null,
    boardId: raw.originBoardId as number,
    goal: raw.goal as string | undefined,
  }
}

export function normalizeBoard(raw: Record<string, unknown>): Board {
  const loc = raw.location as Record<string, unknown> | undefined
  return {
    id: raw.id as number,
    name: raw.name as string,
    type: (raw.type as Board['type']) ?? 'scrum',
    projectKey: (loc?.projectKey as string) ?? '',
    projectId: (loc?.projectId as number) ?? 0,
  }
}
