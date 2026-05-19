import { getZephyrClient } from '@/api/zephyrClient'
import { useSettingsStore } from '@/store/settingsStore'
import type {
  ZephyrTestExecution,
  ZephyrTestCase,
  ZephyrTestCycle,
  ZephyrTestStats,
} from '@/models'

// ─── API base paths ───────────────────────────────────────────────────────────

const BASE_V1 = '/public/rest/api/1.0' // Zephyr Squad / Zephyr for Jira Cloud
const BASE_V2 = '/testexecutions' // Zephyr Scale

// ─── Helper to get product type ──────────────────────────────────────────────

function getProductType(): 'zephyr-scale' | 'zephyr-squad' | '' {
  const { zephyrProductType } = useSettingsStore.getState()
  return zephyrProductType
}

// ─── Raw API response shapes ──────────────────────────────────────────────────

// Zephyr Squad (v1) shapes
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

// Zephyr Scale (v2) shapes
interface ZephyrScaleExecution {
  id: string
  key: string
  testCaseKey?: string
  testCaseName?: string
  status?: {
    name: string
    color?: string
  }
  testCycleName?: string
  actualEndDate?: string
  executedBy?: {
    accountId: string
    name: string
  }
  comment?: string
  jiraIssueKey?: string
}

interface ZephyrScaleResponse {
  values: ZephyrScaleExecution[]
  next?: string
}

// ─── Normalizers ──────────────────────────────────────────────────────────────

function normalizeStatus(s: ZFJStatus | undefined): { id: string; name: string; color: string } {
  if (!s) {
    return { id: '0', name: 'UNEXECUTED', color: '#9E9E9E' }
  }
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

function normalizeScaleExecution(raw: ZephyrScaleExecution, issueKey: string): ZephyrTestExecution {
  return {
    id: raw.id,
    key: raw.key,
    testCaseKey: raw.testCaseKey ?? raw.key,
    testCaseName: raw.testCaseName,
    status: {
      id: raw.status?.name ?? 'Not Executed',
      name: raw.status?.name ?? 'Not Executed',
      color: raw.status?.color ?? '#9E9E9E',
    },
    testCycleKey: '',
    testCycleName: raw.testCycleName,
    actualEndDate: raw.actualEndDate,
    executedBy: raw.executedBy
      ? { accountId: raw.executedBy.accountId, displayName: raw.executedBy.name }
      : undefined,
    issueKey: raw.jiraIssueKey ?? issueKey,
    comment: raw.comment,
  }
}

// ─── Zephyr Squad (v1) API calls ──────────────────────────────────────────────

async function zqlSearch(
  zqlQuery: string,
  maxRecords = 100,
  offset = 0
): Promise<ZFJSearchResult[]> {
  const client = getZephyrClient()
  const { zephyrAccountId } = useSettingsStore.getState()
  const res = await client.get<ZFJSearchResponse>(`${BASE_V1}/zql/search`, {
    params: { zqlQuery, maxRecords, offset, expand: 'executionStatus', accountId: zephyrAccountId },
  })
  return res.data?.searchObjectList ?? []
}

async function zqlSearchAll(zqlQuery: string): Promise<ZFJSearchResult[]> {
  const client = getZephyrClient()
  const { zephyrAccountId } = useSettingsStore.getState()
  const results: ZFJSearchResult[] = []
  const maxRecords = 100
  let offset = 0

  while (true) {
    const res = await client.get<ZFJSearchResponse>(`${BASE_V1}/zql/search`, {
      params: { zqlQuery, maxRecords, offset, expand: 'executionStatus', accountId: zephyrAccountId },
    })
    const page = res.data
    results.push(...(page.searchObjectList ?? []))
    if (results.length >= page.totalCount || (page.searchObjectList ?? []).length === 0) break
    offset += maxRecords
  }

  return results
}

// ─── Zephyr Scale (v2) API calls ──────────────────────────────────────────────

async function getScaleExecutionsForIssue(issueKey: string): Promise<ZephyrScaleExecution[]> {
  const client = getZephyrClient()
  const results: ZephyrScaleExecution[] = []
  let startAt = 0
  const maxResults = 100

  while (true) {
    const res = await client.get<ZephyrScaleResponse>(BASE_V2, {
      params: { jiraIssueKey: issueKey, maxResults, startAt },
    })
    const page = res.data
    results.push(...(page.values ?? []))
    
    if (!page.next || (page.values ?? []).length === 0) break
    startAt += maxResults
  }

  return results
}

// ─── Public service functions ─────────────────────────────────────────────────

export async function getTestExecutionsForIssue(issueKey: string): Promise<ZephyrTestExecution[]> {
  const productType = getProductType()
  
  if (productType === 'zephyr-scale') {
    const scaleExecutions = await getScaleExecutionsForIssue(issueKey)
    return scaleExecutions.map((e) => normalizeScaleExecution(e, issueKey))
  } else {
    // Zephyr Squad (v1)
    const results = await zqlSearchAll(`issueKey = "${issueKey}"`)
    return results.map((r) => normalizeExecution(r.execution, issueKey))
  }
}

export async function getTestExecutionsForIssues(
  issueKeys: string[]
): Promise<ZephyrTestStats[]> {
  if (issueKeys.length === 0) return []

  const productType = getProductType()
  
  if (productType === 'zephyr-scale') {
    // Zephyr Scale: fetch each issue individually (no batch ZQL)
    const allStats: ZephyrTestStats[] = []
    
    for (const issueKey of issueKeys) {
      try {
        const executions = await getScaleExecutionsForIssue(issueKey)
        const normalized = executions.map((e) => normalizeScaleExecution(e, issueKey))
        allStats.push(buildTestStats(issueKey, normalized))
      } catch {
        // On error, create stats with 0 executions
        allStats.push(buildTestStats(issueKey, []))
      }
    }
    
    return allStats
  } else {
    // Zephyr Squad (v1): batch using ZQL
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
  const productType = getProductType()
  
  if (productType === 'zephyr-scale') {
    // Zephyr Scale doesn't use the same cycle endpoint
    // For now, return empty array
    return []
  }
  
  // Zephyr Squad (v1)
  const client = getZephyrClient()
  // Zephyr for Jira Cloud cycles endpoint requires numeric projectId and versionId
  // versionId=-1 means "Unscheduled" — catches all cycles across versions
  const res = await client.get<Record<string, ZFJCycleEntry>>(`${BASE_V1}/cycles`, {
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

export async function pingZephyr(projectKey: string): Promise<{ executions: number }> {
  const productType = getProductType()
  
  if (productType === 'zephyr-scale') {
    // For Zephyr Scale, try to get executions for any issue
    const client = getZephyrClient()
    const res = await client.get<ZephyrScaleResponse>(BASE_V2, {
      params: { maxResults: 1 },
    })
    return { executions: res.data?.values?.length ?? 0 }
  } else {
    // For Zephyr Squad, use ZQL search
    const results = await zqlSearch(`projectKey = "${projectKey}"`, 1, 0)
    return { executions: results.length }
  }
}

// Unused but kept for type compatibility
export async function getTestCasesForIssue(_issueKey: string): Promise<ZephyrTestCase[]> {
  return []
}
