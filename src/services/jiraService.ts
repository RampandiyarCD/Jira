import { getJiraClient, JiraApiError } from '@/api/jiraClient'
import { fetchAllPages, paginatedGet } from '@/api/paginator'
import type { Board, Project, Sprint, JiraUser } from '@/models'
import { STORY_POINT_FIELDS } from './normalizer'

// ─── Projects ────────────────────────────────────────────────────────────────

export async function getProjects(): Promise<Project[]> {
  const client = getJiraClient()
  const res = await client.get<Project[]>('/rest/api/3/project', {
    params: { expand: 'description,lead,url', maxResults: 200 },
  })
  return res.data
}

export async function getMyself(): Promise<JiraUser> {
  const client = getJiraClient()
  const res = await client.get<JiraUser>('/rest/api/3/myself')
  return res.data
}

// ─── Boards ──────────────────────────────────────────────────────────────────

export async function getBoards(projectKeyOrId?: string): Promise<Board[]> {
  return paginatedGet<Board>('/rest/agile/1.0/board', {
    ...(projectKeyOrId ? { projectKeyOrId } : {}),
  })
}

/** Get a single board's details (includes type: scrum | kanban | simple) */
export async function getBoard(boardId: number): Promise<Board> {
  const client = getJiraClient()
  try {
    const res = await client.get<Board>(`/rest/agile/1.0/board/${boardId}`)
    return res.data
  } catch (err: unknown) {
    const error = err as { response?: { status: number } }
    if (error.response?.status !== 403) throw err
    
    // 403 fallback chain: try boards list
    try {
      const boards = await paginatedGet<Board>('/rest/agile/1.0/board', {})
      const found = boards.find((b) => b.id === boardId)
      if (found) return found
    } catch {
      // Boards list failed too — try config endpoint
      try {
        const config = await client.get(`/rest/agile/1.0/board/${boardId}/configuration`)
        return { id: boardId, name: config.data.name || `Board ${boardId}`, type: 'scrum' } as Board
      } catch {
        // All fallbacks exhausted — return default
        return { id: boardId, name: `Board ${boardId}`, type: 'scrum' } as Board
      }
    }
    throw err
  }
}

export async function getAllBoards(): Promise<Board[]> {
  return paginatedGet<Board>('/rest/agile/1.0/board', {})
}

// ─── Sprints ─────────────────────────────────────────────────────────────────

export async function getSprints(boardId: number, state?: string): Promise<Sprint[]> {
  return fetchAllPages<Sprint>(async (startAt, maxResults) => {
    const client = getJiraClient()
    const res = await client.get(`/rest/agile/1.0/board/${boardId}/sprint`, {
      params: { startAt, maxResults, ...(state ? { state } : {}) },
    })
    return res.data
  })
}

export async function getActiveSprint(boardId: number): Promise<Sprint | null> {
  const sprints = await getSprints(boardId, 'active')
  return sprints[0] ?? null
}

// ─── Issues ──────────────────────────────────────────────────────────────────

const ISSUE_FIELDS = [
  'summary',
  'status',
  'issuetype',
  'priority',
  'assignee',
  'reporter',
  'created',
  'updated',
  'resolutiondate',
  ...STORY_POINT_FIELDS,
  'customfield_10014', // epic link
  'customfield_10008', // sprint
  'labels',
  'components',
  'issuelinks',
  'parent',
  'fixVersions',
  'timetracking',
  'worklog',
].join(',')

export interface RawIssue {
  id: string
  key: string
  fields: Record<string, unknown>
  changelog?: {
    histories: Array<{
      id: string
      created: string
      author: Record<string, unknown>
      items: Array<Record<string, unknown>>
    }>
  }
}

export async function searchIssues(
  jql: string,
  includeChangelog = true
): Promise<RawIssue[]> {
  return fetchAllPages<RawIssue>(async (startAt, maxResults) => {
    const client = getJiraClient()
    // Try POST /rest/api/3/search/jql first (current endpoint)
    try {
      const res = await client.post('/rest/api/3/search/jql', {
        jql,
        startAt,
        maxResults,
        fields: ISSUE_FIELDS.split(','),
        expand: includeChangelog ? ['changelog'] : [],
      })
      return res.data
    } catch (err: unknown) {
      const status = err instanceof JiraApiError ? err.status : (err as { response?: { status?: number } }).response?.status
      // If 403/410/400, try fallback to POST /rest/api/3/search
      if (status === 403 || status === 410 || status === 400) {
        const res = await client.post('/rest/api/3/search', {
          jql,
          startAt,
          maxResults,
          fields: ISSUE_FIELDS.split(','),
          expand: includeChangelog ? ['changelog'] : [],
        })
        return res.data
      }
      throw err
    }
  }, 50) // smaller page size due to changelog payload
}

function fetchAgileIssues(url: string): Promise<RawIssue[]> {
  return fetchAllPages<RawIssue>(async (startAt, maxResults) => {
    const res = await getJiraClient().get(url, {
      params: { startAt, maxResults, fields: ISSUE_FIELDS, expand: 'changelog' },
    })
    return res.data
  }, 50)
}

export async function getSprintIssues(sprintId: number): Promise<RawIssue[]> {
  return fetchAgileIssues(`/rest/agile/1.0/sprint/${sprintId}/issue`)
}

/**
 * Official Jira Agile endpoint for board issues.
 * Works for both Scrum and Kanban: GET /rest/agile/1.0/board/{boardId}/issue
 */
export async function getBoardIssues(boardId: number): Promise<RawIssue[]> {
  return fetchAgileIssues(`/rest/agile/1.0/board/${boardId}/issue`)
}

export async function getEpicIssues(epicKey: string): Promise<RawIssue[]> {
  return searchIssues(
    `"Epic Link" = "${epicKey}" OR parent = "${epicKey}" ORDER BY created ASC`
  )
}

export async function getIssuesByParentKeys(parentKeys: string[]): Promise<RawIssue[]> {
  if (parentKeys.length === 0) return []
  const inList = parentKeys.map((k) => `"${k}"`).join(', ')
  return searchIssues(`parent in (${inList}) ORDER BY created ASC`, false)
}

// ─── Users ───────────────────────────────────────────────────────────────────

export async function getProjectUsers(projectKey: string): Promise<JiraUser[]> {
  const client = getJiraClient()
  const res = await client.get<JiraUser[]>('/rest/api/3/user/assignable/multiProjectSearch', {
    params: { projectKeys: projectKey, maxResults: 200 },
  })
  return res.data
}

// ─── Worklogs ────────────────────────────────────────────────────────────────

export interface Worklog {
  id: string
  author: JiraUser
  created: string
  started: string
  timeSpentSeconds: number
  comment?: unknown
}

export async function getWorklogs(issueKey: string): Promise<Worklog[]> {
  return fetchAllPages<Worklog>(async (startAt, maxResults) => {
    const client = getJiraClient()
    const res = await client.get(`/rest/api/3/issue/${issueKey}/worklog`, {
      params: { startAt, maxResults },
    })
    return res.data
  })
}

// ─── Versions / Releases ─────────────────────────────────────────────────────

export interface JiraVersion {
  id: string
  name: string
  description?: string
  released: boolean
  archived: boolean
  releaseDate?: string
  startDate?: string
  projectId: number
}

export async function getProjectVersions(projectKey: string): Promise<JiraVersion[]> {
  const client = getJiraClient()
  const res = await client.get(`/rest/api/3/project/${projectKey}/version`, {
    params: { maxResults: 100, orderBy: '-releaseDate' },
  })
  return Array.isArray(res.data) ? res.data : (res.data as unknown as { values: JiraVersion[] }).values ?? []
}

// ─── Issue Detail with Links ──────────────────────────────────────────────────

export interface RawIssueLink {
  id: string
  type: { name: string; inward: string; outward: string }
  inwardIssue?: Record<string, unknown>
  outwardIssue?: Record<string, unknown>
}

export async function getIssueLinks(issueKey: string): Promise<RawIssueLink[]> {
  const client = getJiraClient()
  const res = await client.get(`/rest/api/3/issue/${issueKey}`, {
    params: { fields: 'issuelinks' },
  })
  const fields = (res.data as { fields: Record<string, unknown> }).fields
  return (fields.issuelinks as RawIssueLink[]) ?? []
}

/**
 * Fetches all stories (and sub-tasks) for an epic and their issuelinks fields.
 * Tries multiple JQL strategies in order — each Jira Cloud instance exposes
 * different fields depending on version and permissions.
 *
 * Strategy order:
 *  1. "Epic Link" = KEY OR parent = KEY          (classic + next-gen)
 *  2. cf[10014] = KEY OR parent = KEY            (explicit custom-field ID)
 *  3. parent = KEY                               (next-gen hierarchy only)
 *  4. issuekey in childIssuesOf("KEY")           (Jira Software specific)
 */
export async function getEpicStoriesWithLinks(epicKey: string): Promise<RawIssue[]> {
  const strategies = [
    `("Epic Link" = "${epicKey}" OR parent = "${epicKey}") ORDER BY issuetype ASC, created ASC`,
    `(cf[10014] = "${epicKey}" OR parent = "${epicKey}") ORDER BY issuetype ASC, created ASC`,
    `parent = "${epicKey}" ORDER BY issuetype ASC, created ASC`,
    `issuekey in childIssuesOf("${epicKey}") ORDER BY issuetype ASC, created ASC`,
  ]

  for (const jql of strategies) {
    try {
      const results = await searchIssues(jql, false)
      if (results.length > 0) return results
    } catch (err) {
      const status = err instanceof JiraApiError ? err.status : (err as { response?: { status?: number } }).response?.status
      // On 403/400 (field not accessible / invalid JQL) try next strategy
      if (status === 403 || status === 400) continue
      throw err // re-throw non-permission errors immediately
    }
  }

  // All strategies returned 0 results or soft-failed — return empty
  return []
}

/**
 * Filters already-loaded board issues for an epic key.
 * Used as a last-resort fallback when all JQL search strategies fail.
 */
export function filterBoardIssuesByEpicKey<T extends { epicKey: string | null; parentKey: string | null; key: string }>(
  issues: T[],
  epicKey: string
): T[] {
  // Direct epic members + their children (sub-tasks whose parent is an epic member)
  const directKeys = new Set<string>()
  const result: T[] = []
  for (const i of issues) {
    if (i.epicKey === epicKey) {
      result.push(i)
      directKeys.add(i.key)
    }
  }
  // Also include children of those issues
  for (const i of issues) {
    if (i.parentKey && directKeys.has(i.parentKey) && !directKeys.has(i.key)) {
      result.push(i)
    }
  }
  return result
}

/**
 * Fetches linked and related test issues for a Story.
 * Returns test tickets that are linked to or related to the given story key.
 */
export async function getLinkedTestIssuesForStory(storyKey: string): Promise<RawIssue[]> {
  const client = getJiraClient()
  
  // First, get the issue with its links
  const issueRes = await client.get(`/rest/api/3/issue/${storyKey}`, {
    params: { fields: 'issuelinks,subtasks' },
  })
  const fields = (issueRes.data as { fields: Record<string, unknown> }).fields
  const links = (fields.issuelinks as RawIssueLink[]) ?? []
  
  // Extract linked issue keys
  const linkedKeys: string[] = []
  for (const link of links) {
    if (link.inwardIssue) {
      linkedKeys.push((link.inwardIssue as { key: string }).key)
    }
    if (link.outwardIssue) {
      linkedKeys.push((link.outwardIssue as { key: string }).key)
    }
  }
  
  // Also check for subtasks
  const subtasks = (fields.subtasks as Array<{ key: string }>) ?? []
  for (const subtask of subtasks) {
    linkedKeys.push(subtask.key)
  }
  
  if (linkedKeys.length === 0) {
    return []
  }
  
  // Fetch all linked issues and filter for test types
  const jql = `issuekey in (${linkedKeys.map(k => `"${k}"`).join(',')}) ORDER BY created ASC`
  const allLinkedIssues = await searchIssues(jql, false)
  
  // Filter for test type issues
  const TEST_TYPES = new Set(['test', 'qa', 'quality', 'testing', 'qc', 'test case'])
  const testIssues = allLinkedIssues.filter(issue => {
    const issueType = ((issue.fields.issuetype as Record<string, unknown>)?.name as string ?? '').toLowerCase()
    const t = issueType.trim()
    return TEST_TYPES.has(t) || t.includes('test') || t.includes('qa')
  })
  
  return testIssues
}
