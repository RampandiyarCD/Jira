import { getZephyrClient } from '@/api/zephyrClient'
import { useSettingsStore } from '@/store/settingsStore'
import type {
  ZephyrTestExecution,
  ZephyrTestCase,
  ZephyrTestCycle,
  ZephyrTestStats,
} from '@/models'

// ─── API base path ────────────────────────────────────────────────────────────

const BASE = '/public/rest/api/1.0'

// ─── Raw API response shapes ──────────────────────────────────────────────────

interface ZFJStatus {
  id: number | string
  name: string
  description?: string
  color?: string
  type?: string
}

interface ZFJExecution {
  id: number
  issueId?: number
  issueKey?: string
  summary?: string
  status: ZFJStatus
  cycleName?: string
  cycleId?: number
  versionName?: string
  sprintName?: string
  assignee?: string
  assigneeName?: string
  projectKey?: string
  projectId?: number
  orderId?: number
  label?: string
}

interface ZFJSearchResult {
  execution: ZFJExecution
}

interface ZFJSearchResponse {
  totalCount: number
  maxResultAllowed: number
  searchObjectList: ZFJSearchResult[]
}

// Cycles response is an object keyed by cycle ID (not an array)
interface ZFJCycleEntry {
  id?: number
  name: string
  description?: string
  projectId?: number
  versionId?: number
  startDate?: string
  endDate?: string
  status?: string
}

// ─── Normalizers ──────────────────────────────────────────────────────────────

function normalizeStatus(s: ZFJStatus): { id: string; name: string; color: string } {
  return {
    id: String(s.id),
    name: s.name ?? 'UNEXECUTED',
    color: s.color ?? '#9E9E9E',
  }
}

function normalizeExecution(raw: ZFJExecution, issueKey: string): ZephyrTestExecution {
  return {
    id: String(raw.id),
    key: String(raw.id),
    testCaseKey: String(raw.id),
    testCaseName: raw.summary,
    status: normalizeStatus(raw.status),
    testCycleKey: String(raw.cycleId ?? ''),
    testCycleName: raw.cycleName,
    actualEndDate: undefined,
    executedBy: raw.assigneeName
      ? { accountId: raw.assignee ?? '', displayName: raw.assigneeName }
      : undefined,
    issueKey: raw.issueKey ?? issueKey,
    comment: undefined,
  }
}

// ─── ZQL Search ───────────────────────────────────────────────────────────────

/**
 * Search executions using ZQL (Zephyr Query Language).
 * Example: issueKey = "PROJ-1"  or  issueKey IN ("PROJ-1","PROJ-2")
 */
async function zqlSearch(
  zqlQuery: string,
  maxRecords = 100,
  offset = 0
): Promise<ZFJSearchResult[]> {
  const client = getZephyrClient()
  const { zephyrAccountId } = useSettingsStore.getState()
  const res = await client.get<ZFJSearchResponse>(`${BASE}/zql/search`, {
    params: { zqlQuery, maxRecords, offset, expand: 'executionStatus', accountId: zephyrAccountId },
  })
  return res.data?.searchObjectList ?? []
}

/**
 * Paginated ZQL search — fetches all pages up to the server limit.
 */
async function zqlSearchAll(zqlQuery: string): Promise<ZFJSearchResult[]> {
  const client = getZephyrClient()
  const { zephyrAccountId } = useSettingsStore.getState()
  const results: ZFJSearchResult[] = []
  const maxRecords = 100
  let offset = 0

  while (true) {
    const res = await client.get<ZFJSearchResponse>(`${BASE}/zql/search`, {
      params: { zqlQuery, maxRecords, offset, expand: 'executionStatus', accountId: zephyrAccountId },
    })
    const page = res.data
    results.push(...(page.searchObjectList ?? []))
    if (results.length >= page.totalCount || (page.searchObjectList ?? []).length === 0) break
    offset += maxRecords
  }

  return results
}

// ─── Public service functions ─────────────────────────────────────────────────

export async function getTestExecutionsForIssue(issueKey: string): Promise<ZephyrTestExecution[]> {
  const results = await zqlSearchAll(`issueKey = "${issueKey}"`)
  return results.map((r) => normalizeExecution(r.execution, issueKey))
}

export async function getTestExecutionsForIssues(
  issueKeys: string[]
): Promise<ZephyrTestStats[]> {
  if (issueKeys.length === 0) return []

  // Batch into groups of 20 to respect rate limits and URL length
  const batchSize = 20
  const allStats: ZephyrTestStats[] = []

  for (let i = 0; i < issueKeys.length; i += batchSize) {
    const batch = issueKeys.slice(i, i + batchSize)
    const inList = batch.map((k) => `"${k}"`).join(', ')
    const zql = `issueKey IN (${inList})`

    let results: ZFJSearchResult[] = []
    try {
      results = await zqlSearchAll(zql)
    } catch {
      // Fallback: fetch individually
      const settled = await Promise.allSettled(batch.map((k) => zqlSearch(`issueKey = "${k}"`)))
      for (const r of settled) {
        if (r.status === 'fulfilled') results.push(...r.value)
      }
    }

    // Group results by issueKey
    const byIssue = new Map<string, ZFJExecution[]>()
    for (const { execution } of results) {
      const key = execution.issueKey ?? ''
      const list = byIssue.get(key) ?? []
      list.push(execution)
      byIssue.set(key, list)
    }

    // Build stats for each issue in the batch (including those with 0 executions)
    for (const issueKey of batch) {
      const execs = byIssue.get(issueKey) ?? []
      const normalized = execs.map((e) => normalizeExecution(e, issueKey))
      allStats.push(buildTestStats(issueKey, normalized))
    }
  }

  return allStats
}

export function buildTestStats(
  issueKey: string,
  executions: ZephyrTestExecution[]
): ZephyrTestStats {
  let passed = 0, failed = 0, blocked = 0, notExecuted = 0, inProgress = 0

  for (const exec of executions) {
    const s = exec.status.name.toLowerCase()
    if (s === 'pass' || s.includes('pass')) passed++
    else if (s === 'fail' || s.includes('fail')) failed++
    else if (s === 'blocked' || s === 'block' || s.includes('block')) blocked++
    else if (s === 'wip' || s.includes('progress') || s.includes('in progress')) inProgress++
    else notExecuted++ // UNEXECUTED or unknown
  }

  const total = executions.length
  return {
    issueKey,
    total,
    passed,
    failed,
    blocked,
    notExecuted,
    inProgress,
    passRate: total > 0 ? Math.round((passed / total) * 100) : 0,
    executions,
  }
}

export async function getTestCycles(projectId: number | string): Promise<ZephyrTestCycle[]> {
  const client = getZephyrClient()
  // Zephyr for Jira Cloud cycles endpoint requires numeric projectId and versionId
  // versionId=-1 means "Unscheduled" — catches all cycles across versions
  const res = await client.get<Record<string, ZFJCycleEntry>>(`${BASE}/cycles`, {
    params: { projectId, versionId: -1 },
  })

  const data = res.data ?? {}
  return Object.entries(data)
    .filter(([key]) => key !== 'recordsCount')
    .map(([id, cycle]): ZephyrTestCycle => ({
      id,
      key: id,
      name: cycle.name ?? `Cycle ${id}`,
      status: cycle.status ?? 'Unknown',
      description: cycle.description,
      plannedStartDate: cycle.startDate,
      plannedEndDate: cycle.endDate,
    }))
}

/**
 * Lightweight ping — fetches 1 execution (any) to verify JWT credentials.
 * Uses executionStatus IS NOT EMPTY which is always valid ZQL.
 */
export async function pingZephyr(_projectKey: string): Promise<{ executions: number }> {
  // TODO: Replace CTXTECH-1 with a real issue key from your Jira instance
  const results = await zqlSearch('issueKey = "CTXTECH-1"', 1, 0)
  return { executions: results.length }
}

// Unused but kept for type compatibility
export async function getTestCasesForIssue(_issueKey: string): Promise<ZephyrTestCase[]> {
  return []
}
