import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo } from 'react'
import { useSettingsStore } from '@/store/settingsStore'
import {
  getMyself,
  getProjects,
  getBoards,
  getAllBoards,
  getBoard,
  getSprints,
  getBoardIssues,
  getEpicIssues,
  getIssuesByParentKeys,
  getProjectUsers,
  getProjectVersions,
  getEpicStoriesWithLinks,
  filterBoardIssuesByEpicKey,
} from '@/services/jiraService'
import { normalizeIssue, normalizeSprint, normalizeBoard } from '@/services/normalizer'
import { enrichIssues } from '@/analytics/changelogParser'
import type { JiraIssue, Sprint, Board, Project, JiraUser, StoryExecutionData, IssueLinkRef, PipelineStatus, DeploymentStage } from '@/models'
import { STALE_TIME, GC_TIME } from '@/lib/constants'

function useHasCredentials() {
  const { email, apiToken, jiraBaseUrl } = useSettingsStore()
  return Boolean(email && apiToken && jiraBaseUrl)
}

// ─── Auth / Connection ────────────────────────────────────────────────────────

export function useMyself() {
  const hasCredentials = useHasCredentials()
  return useQuery({
    queryKey: ['myself'],
    queryFn: getMyself,
    enabled: hasCredentials,
    staleTime: STALE_TIME,
    gcTime: GC_TIME,
    retry: 1,
  })
}

// ─── Projects ────────────────────────────────────────────────────────────────

export function useProjects() {
  const hasCredentials = useHasCredentials()
  return useQuery<Project[]>({
    queryKey: ['projects'],
    queryFn: getProjects,
    enabled: hasCredentials,
    staleTime: STALE_TIME,
    gcTime: GC_TIME,
  })
}

// ─── Boards ──────────────────────────────────────────────────────────────────

export function useBoards(projectKey?: string) {
  const hasCredentials = useHasCredentials()
  return useQuery<Board[]>({
    queryKey: ['boards', projectKey],
    queryFn: async () => {
      const raw = projectKey ? await getBoards(projectKey) : await getAllBoards()
      return (raw as unknown as Array<Record<string, unknown>>).map(normalizeBoard)
    },
    enabled: hasCredentials,
    staleTime: STALE_TIME,
    gcTime: GC_TIME,
  })
}

// ─── Sprints ─────────────────────────────────────────────────────────────────

/**
 * Fetches the board details and auto-saves its type to the settings store.
 * This ensures useSprints never calls the sprint endpoint on a Kanban board.
 */
export function useBoard(boardId: number | null) {
  const hasCredentials = useHasCredentials()
  const { setBoard, selectedBoardId, selectedBoardType } = useSettingsStore()
  const query = useQuery<Board>({
    queryKey: ['board', boardId],
    queryFn: async () => {
      const raw = await getBoard(boardId!)
      return raw
    },
    enabled: hasCredentials && boardId !== null,
    staleTime: STALE_TIME,
    gcTime: GC_TIME,
    retry: 1,
  })
    // Auto-save board type whenever it changes
  useEffect(() => {
    if (query.data && boardId !== null && query.data.type !== selectedBoardType) {
      setBoard(boardId, query.data.type as 'scrum' | 'kanban' | 'simple')
    }
  }, [query.data, boardId, selectedBoardType, setBoard])

  // Also save on first load if boardId matches selectedBoardId
  useEffect(() => {
    if (query.data && boardId !== null && boardId === selectedBoardId && !selectedBoardType) {
      setBoard(boardId, query.data.type as 'scrum' | 'kanban' | 'simple')
    }
  }, [query.data, boardId, selectedBoardId, selectedBoardType, setBoard])

  return query
}

export function useSprints(boardId: number | null) {
  const hasCredentials = useHasCredentials()
  // Fetch the board to know its type — never use stale localStorage type
  const { data: boardData } = useBoard(boardId)
  const boardType = boardData?.type ?? useSettingsStore.getState().selectedBoardType
  const isKanban = boardType === 'kanban' || boardType === 'simple'
  return useQuery<Sprint[]>({
    queryKey: ['sprints', boardId],
    queryFn: async () => {
      const raw = await getSprints(boardId!)
      return (raw as unknown as Array<Record<string, unknown>>).map(normalizeSprint)
    },
    // Don't fire until we know the board type AND it's not Kanban
    enabled: hasCredentials && boardId !== null && boardData !== undefined && !isKanban,
    staleTime: STALE_TIME,
    gcTime: GC_TIME,
    retry: 0,
  })
}

// ─── Issues ──────────────────────────────────────────────────────────────────

/**
 * Fetches ALL issues on a board (all columns, all sprints) via
 * GET /rest/agile/1.0/board/{boardId}/issue — works for both Scrum & Kanban.
 * Also returns sprints and activeSprint so callers need only one hook.
 */
export function useBoardAllIssues(boardId: number | null) {
  const hasCredentials = useHasCredentials()
  const { data: sprints = [], isLoading: loadingSprints } = useSprints(boardId)

  const activeSprint: Sprint | null = sprints.find((s) => s.state === 'active') ?? null

  const issuesQuery = useQuery<JiraIssue[]>({
    queryKey: ['boardAllIssues', boardId],
    queryFn: async () => {
      const raw = await getBoardIssues(boardId!)
      const normalized = raw.map(normalizeIssue)
      return enrichIssues(normalized)
    },
    enabled: hasCredentials && boardId !== null,
    staleTime: STALE_TIME,
    gcTime: GC_TIME,
  })

  return {
    data: issuesQuery.data ?? [],
    isLoading: issuesQuery.isLoading || loadingSprints,
    sprints,
    activeSprint,
  }
}

// ─── Epics ───────────────────────────────────────────────────────────────────

export function useEpicIssues(epicKey: string | null) {
  const hasCredentials = useHasCredentials()
  return useQuery<JiraIssue[]>({
    queryKey: ['epicIssues', epicKey],
    queryFn: async () => {
      const raw = await getEpicIssues(epicKey!)
      const normalized = raw.map(normalizeIssue)
      return enrichIssues(normalized)
    },
    enabled: hasCredentials && Boolean(epicKey),
    staleTime: STALE_TIME,
    gcTime: GC_TIME,
    retry: 0, // Epic search may fail for limited permissions
  })
}

export function useChildIssues(parentKeys: string[]) {
  const hasCredentials = useHasCredentials()
  const sortedKeys = [...parentKeys].sort().join(',')
  return useQuery<JiraIssue[]>({
    queryKey: ['childIssues', sortedKeys],
    queryFn: async () => {
      const raw = await getIssuesByParentKeys(parentKeys)
      const normalized = raw.map(normalizeIssue)
      return enrichIssues(normalized)
    },
    enabled: hasCredentials && parentKeys.length > 0,
    staleTime: STALE_TIME,
    gcTime: GC_TIME,
  })
}

// ─── Users ───────────────────────────────────────────────────────────────────

export function useProjectUsers(projectKey: string | null) {
  const hasCredentials = useHasCredentials()
  return useQuery<JiraUser[]>({
    queryKey: ['users', projectKey],
    queryFn: () => getProjectUsers(projectKey!),
    enabled: hasCredentials && Boolean(projectKey),
    staleTime: STALE_TIME,
    gcTime: GC_TIME,
  })
}

// ─── Versions / Releases ─────────────────────────────────────────────────────

export function useVersions(projectKey: string | null) {
  const hasCredentials = useHasCredentials()
  return useQuery({
    queryKey: ['versions', projectKey],
    queryFn: () => getProjectVersions(projectKey!),
    enabled: hasCredentials && Boolean(projectKey),
    staleTime: STALE_TIME,
    gcTime: GC_TIME,
  })
}

// ─── Epic Execution ───────────────────────────────────────────────────────────

const DEV_TYPES = new Set(['development', 'dev task', 'feature', 'task', 'sub-task', 'subtask'])
const TEST_TYPES = new Set(['test', 'qa', 'quality', 'testing', 'qc', 'test case'])
const DEVOPS_TYPES = new Set(['devops', 'infrastructure', 'deployment', 'release', 'ops', 'infra'])

function categorizeSubtask(issueType: string): 'dev' | 'test' | 'devops' | 'other' {
  const t = issueType.toLowerCase()
  if (TEST_TYPES.has(t) || t.includes('test') || t.includes('qa')) return 'test'
  if (DEVOPS_TYPES.has(t) || t.includes('deploy') || t.includes('infra') || t.includes('ops')) return 'devops'
  if (DEV_TYPES.has(t) || t.includes('dev') || t.includes('task') || t.includes('sub')) return 'dev'
  return 'other'
}

function extractIssueLinkRefs(raw: Record<string, unknown>): {
  links: IssueLinkRef[]
  blockers: IssueLinkRef[]
  isBlocking: IssueLinkRef[]
} {
  const rawLinks = raw.issuelinks as Array<Record<string, unknown>> | undefined
  if (!rawLinks?.length) return { links: [], blockers: [], isBlocking: [] }

  const links: IssueLinkRef[] = []
  const blockers: IssueLinkRef[] = []
  const isBlocking: IssueLinkRef[] = []

  for (const link of rawLinks) {
    const typeObj = link.type as Record<string, unknown> | undefined
    const typeName = (typeObj?.name as string) ?? 'relates'
    const inward = (typeObj?.inward as string) ?? typeName
    const outward = (typeObj?.outward as string) ?? typeName

    for (const [direction, , issueField] of [
      ['inward', inward, 'inwardIssue'],
      ['outward', outward, 'outwardIssue'],
    ] as const) {
      const issueRaw = link[issueField] as Record<string, unknown> | undefined
      if (!issueRaw) continue
      const fields = issueRaw.fields as Record<string, unknown> | undefined
      const statusObj = fields?.status as Record<string, unknown> | undefined
      const typeObj2 = fields?.issuetype as Record<string, unknown> | undefined
      const priorityObj = fields?.priority as Record<string, unknown> | undefined

      const ref: IssueLinkRef = {
        type: typeName,
        direction,
        issueKey: (issueRaw.key as string) ?? '',
        issueSummary: (fields?.summary as string) ?? '',
        issueStatus: (statusObj?.name as string) ?? 'Unknown',
        issueType: (typeObj2?.name as string) ?? 'Unknown',
        priority: (priorityObj?.name as string) ?? 'Medium',
      }
      links.push(ref)

      const lower = typeName.toLowerCase()
      if (lower.includes('block')) {
        if (direction === 'inward') blockers.push(ref)
        else isBlocking.push(ref)
      }
    }
  }

  return { links, blockers, isBlocking }
}

const PIPELINE_LABELS: Record<string, { env: string; label: string }> = {
  'deployed-to-dev': { env: 'dev', label: 'Development' },
  'deployed-dev': { env: 'dev', label: 'Development' },
  'deployed-to-qa': { env: 'qa', label: 'QA / Test' },
  'deployed-qa': { env: 'qa', label: 'QA / Test' },
  'deployed-to-staging': { env: 'staging', label: 'Staging' },
  'deployed-staging': { env: 'staging', label: 'Staging' },
  'deployed-to-prod': { env: 'prod', label: 'Production' },
  'deployed-prod': { env: 'prod', label: 'Production' },
  'released': { env: 'prod', label: 'Production' },
}

const PIPELINE_ORDER = ['dev', 'qa', 'staging', 'prod']

function derivePipeline(issue: JiraIssue): PipelineStatus {
  const labels = (issue.labels ?? []).map((l) => l.toLowerCase())
  const fixVersions = (issue.raw?.fixVersions as Array<{ released?: boolean }> | undefined) ?? []
  const hasRelease = fixVersions.some((v) => v.released)

  const deployedEnvs = new Set<string>()
  for (const label of labels) {
    const match = PIPELINE_LABELS[label]
    if (match) deployedEnvs.add(match.env)
  }
  if (hasRelease) deployedEnvs.add('prod')

  // Highest deployed env index
  let maxDeployedIdx = -1
  for (const env of deployedEnvs) {
    const idx = PIPELINE_ORDER.indexOf(env)
    if (idx > maxDeployedIdx) maxDeployedIdx = idx
  }

  const stages: DeploymentStage[] = PIPELINE_ORDER.map((env, idx): DeploymentStage => {
    const labels: Record<string, string> = { dev: 'Development', qa: 'QA / Test', staging: 'Staging', prod: 'Production' }
    let status: DeploymentStage['status']
    if (idx <= maxDeployedIdx) status = 'success'
    else if (idx === maxDeployedIdx + 1 && issue.statusCategory === 'In Progress') status = 'in_progress'
    else status = 'pending'
    return { name: env, label: labels[env], status, environment: env }
  })

  const overall = maxDeployedIdx >= 3 ? 'green'
    : maxDeployedIdx >= 1 ? 'yellow'
    : stages.some((s) => s.status === 'failed') ? 'red'
    : 'unknown'

  return { issueKey: issue.key, stages, overallStatus: overall }
}

/**
 * Builds a comprehensive execution data structure for every story under an epic.
 * Stories are separated from sub-tasks, and sub-tasks are categorized by type.
 *
 * Falls back to already-loaded board issues if the JQL search fails (403/empty).
 */
export function useEpicExecution(epicKey: string | null) {
  const hasCredentials = useHasCredentials()
  const { selectedBoardId } = useSettingsStore()

  // Primary: dedicated search with multi-strategy JQL fallback
  const rawQuery = useQuery({
    queryKey: ['epicExecution', epicKey],
    queryFn: async () => {
      const raw = await getEpicStoriesWithLinks(epicKey!)
      return raw.map(normalizeIssue)
    },
    enabled: hasCredentials && Boolean(epicKey),
    staleTime: STALE_TIME,
    gcTime: GC_TIME,
    retry: 0,
  })

  // Fallback: board issues already in cache (zero extra network calls)
  const boardQuery = useQuery<JiraIssue[]>({
    queryKey: ['boardAllIssues', selectedBoardId],
    enabled: false, // never fires — reads from cache only
    queryFn: async () => {
      const raw = await getBoardIssues(selectedBoardId!)
      return raw.map(normalizeIssue)
    },
  })

  const useFallback =
    !rawQuery.isLoading &&
    (rawQuery.error != null || (rawQuery.data?.length === 0 && epicKey != null))

  const allIssues = useMemo(() => {
    if (rawQuery.data && rawQuery.data.length > 0) return rawQuery.data
    if (useFallback && boardQuery.data && epicKey) {
      return filterBoardIssuesByEpicKey(boardQuery.data, epicKey)
    }
    return rawQuery.data ?? []
  }, [rawQuery.data, boardQuery.data, useFallback, epicKey])

  const execution = useMemo((): StoryExecutionData[] => {
    if (!allIssues.length) return []

    const stories = allIssues.filter(
      (i) =>
        i.issueType.toLowerCase() === 'story' ||
        i.issueType.toLowerCase() === 'user story'
    )

    // Include sub-tasks and other types — classify by parentKey
    const byParent = new Map<string, JiraIssue[]>()
    for (const issue of allIssues) {
      if (!issue.parentKey) continue
      const list = byParent.get(issue.parentKey) ?? []
      list.push(issue)
      byParent.set(issue.parentKey, list)
    }

    return stories.map((story): StoryExecutionData => {
      const children = byParent.get(story.key) ?? []
      const devCards: JiraIssue[] = []
      const testCards: JiraIssue[] = []
      const devopsCards: JiraIssue[] = []
      const otherSubtasks: JiraIssue[] = []

      for (const child of children) {
        const cat = categorizeSubtask(child.issueType)
        if (cat === 'dev') devCards.push(child)
        else if (cat === 'test') testCards.push(child)
        else if (cat === 'devops') devopsCards.push(child)
        else otherSubtasks.push(child)
      }

      const rawLinks = story.raw?.issuelinks as Array<Record<string, unknown>> | undefined
      const { links, blockers, isBlocking } = rawLinks?.length
        ? extractIssueLinkRefs(story.raw as Record<string, unknown>)
        : { links: [], blockers: [], isBlocking: [] }

      return {
        story,
        devCards,
        testCards,
        devopsCards,
        otherSubtasks,
        linkedIssues: links,
        blockers,
        isBlocking,
        testStats: null, // populated by useZephyrTestStats
        pipeline: derivePipeline(story),
      }
    })
  }, [allIssues])

  return {
    data: execution,
    allIssues,
    isLoading: rawQuery.isLoading,
    // Only surface as error if fallback also has nothing
    error: useFallback && (!boardQuery.data || filterBoardIssuesByEpicKey(boardQuery.data, epicKey ?? '').length === 0)
      ? rawQuery.error
      : null,
    usingFallback: useFallback && allIssues.length > 0,
  }
}
