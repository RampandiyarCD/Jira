import { useMemo, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { format } from 'date-fns'
import {
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
  Clock,
  XCircle,
  MinusCircle,
  ChevronDown,
  ChevronRight,
  FlaskConical,
  Rocket,
  GitBranch,
  Layers,
  AlertTriangle,
  Link2,
  Users,
  BarChart3,
  RefreshCw,
  ExternalLink,
} from 'lucide-react'
import { useSettingsStore } from '@/store/settingsStore'
import { useEpicExecution } from '@/hooks/useJira'
import { useZephyrTestStats } from '@/hooks/useZephyr'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import type {
  StoryExecutionData,
  JiraIssue,
  IssueLinkRef,
  ZephyrTestStats,
  DeploymentStage,
  DeploymentStageStatus,
} from '@/models'
import { cn } from '@/lib/utils'

// ─── Color helpers ────────────────────────────────────────────────────────────

function statusColor(status: string): string {
  const s = status.toLowerCase()
  if (s.includes('done') || s.includes('closed') || s.includes('resolved') || s.includes('complete'))
    return 'bg-green-100 text-green-700 border-green-200'
  if (s.includes('progress') || s.includes('review') || s.includes('testing') || s.includes('qa'))
    return 'bg-blue-100 text-blue-700 border-blue-200'
  if (s.includes('block')) return 'bg-red-100 text-red-700 border-red-200'
  return 'bg-gray-100 text-gray-600 border-gray-200'
}

function priorityDot(p: string): string {
  const lp = p?.toLowerCase()
  if (lp === 'highest' || lp === 'critical') return 'bg-red-500'
  if (lp === 'high') return 'bg-orange-500'
  if (lp === 'medium') return 'bg-yellow-500'
  return 'bg-gray-400'
}

function stageColor(status: DeploymentStageStatus): string {
  if (status === 'success') return 'bg-green-500 text-white'
  if (status === 'failed') return 'bg-red-500 text-white'
  if (status === 'in_progress') return 'bg-blue-500 text-white animate-pulse'
  if (status === 'skipped') return 'bg-gray-300 text-gray-500'
  return 'bg-gray-200 text-gray-400'
}

function testStatusColor(name: string): string {
  const s = name.toLowerCase()
  if (s.includes('pass')) return 'text-green-600 bg-green-50'
  if (s.includes('fail')) return 'text-red-600 bg-red-50'
  if (s.includes('block')) return 'text-orange-600 bg-orange-50'
  if (s.includes('progress')) return 'text-blue-600 bg-blue-50'
  return 'text-gray-500 bg-gray-50'
}

// ─── Small reusable components ────────────────────────────────────────────────

function IssueTypeBadge({ type }: { type: string }) {
  const t = type.toLowerCase()
  const color = t.includes('bug') || t.includes('defect')
    ? 'bg-red-50 text-red-700'
    : t.includes('story') || t.includes('user story')
    ? 'bg-blue-50 text-blue-700'
    : t.includes('task') || t.includes('sub-task')
    ? 'bg-gray-50 text-gray-700'
    : t.includes('test')
    ? 'bg-purple-50 text-purple-700'
    : t.includes('deploy') || t.includes('ops')
    ? 'bg-orange-50 text-orange-700'
    : 'bg-slate-50 text-slate-600'
  return (
    <span className={cn('text-[10px] font-medium px-1.5 py-0.5 rounded border', color)}>
      {type}
    </span>
  )
}

function IssueCard({ issue, compact = false }: { issue: JiraIssue; compact?: boolean }) {
  const { jiraBaseUrl } = useSettingsStore()
  const jiraUrl = jiraBaseUrl ? `${jiraBaseUrl.replace(/\/$/, '')}/browse/${issue.key}` : null

  return (
    <div
      className={cn(
        'flex items-start gap-2 p-2 rounded-lg border bg-white hover:bg-gray-50 transition-colors',
        compact ? 'text-xs' : 'text-sm'
      )}
    >
      <div className={cn('w-2 h-2 rounded-full shrink-0 mt-1', priorityDot(issue.priority))} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 flex-wrap">
          {jiraUrl ? (
            <a
              href={jiraUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-blue-600 hover:underline shrink-0 text-[11px]"
            >
              {issue.key}
            </a>
          ) : (
            <span className="font-mono text-blue-600 shrink-0 text-[11px]">{issue.key}</span>
          )}
          <IssueTypeBadge type={issue.issueType} />
          <span
            className={cn(
              'text-[10px] font-medium px-1.5 py-0.5 rounded border',
              statusColor(issue.status)
            )}
          >
            {issue.status}
          </span>
        </div>
        <p className="text-gray-700 mt-0.5 leading-snug truncate">{issue.summary}</p>
        {!compact && issue.assignee && (
          <p className="text-gray-400 text-[10px] mt-0.5">
            {issue.assignee.displayName}
          </p>
        )}
      </div>
      {issue.storyPoints != null && (
        <span className="shrink-0 text-[10px] font-semibold text-gray-500 bg-gray-100 rounded px-1">
          {issue.storyPoints}pts
        </span>
      )}
    </div>
  )
}

// ─── Zephyr Panel ─────────────────────────────────────────────────────────────

function ZephyrPanel({ stats }: { stats: ZephyrTestStats | null }) {
  const { zephyrAccessKey } = useSettingsStore()
  const [expanded, setExpanded] = useState(false)

  if (!zephyrAccessKey) {
    return (
      <div className="rounded-lg border border-dashed border-purple-200 bg-purple-50 p-3 text-xs text-purple-600 flex items-center gap-2">
        <FlaskConical size={14} />
        <span>
          Configure Zephyr Scale in{' '}
          <Link to="/settings" className="underline">
            Settings
          </Link>{' '}
          to see test execution data.
        </span>
      </div>
    )
  }

  if (!stats || stats.total === 0) {
    return (
      <div className="rounded-lg border border-dashed border-gray-200 bg-gray-50 p-3 text-xs text-gray-400 flex items-center gap-2">
        <FlaskConical size={14} />
        No test executions found in Zephyr.
      </div>
    )
  }

  const passBar = Math.round((stats.passed / stats.total) * 100)
  const failBar = Math.round((stats.failed / stats.total) * 100)
  const blockedBar = Math.round((stats.blocked / stats.total) * 100)
  const neBar = Math.round((stats.notExecuted / stats.total) * 100)

  return (
    <div className="space-y-2">
      {/* Summary row */}
      <div className="flex items-center gap-3 flex-wrap">
        <button
          className="flex items-center gap-1.5 text-xs font-medium text-purple-700 hover:text-purple-900"
          onClick={() => setExpanded((e) => !e)}
        >
          <FlaskConical size={13} />
          Tests: {stats.total}
          {expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        </button>
        <span className="flex items-center gap-1 text-[11px] text-green-600">
          <CheckCircle2 size={11} /> {stats.passed} Passed
        </span>
        <span className="flex items-center gap-1 text-[11px] text-red-600">
          <XCircle size={11} /> {stats.failed} Failed
        </span>
        {stats.blocked > 0 && (
          <span className="flex items-center gap-1 text-[11px] text-orange-600">
            <AlertCircle size={11} /> {stats.blocked} Blocked
          </span>
        )}
        <span className="flex items-center gap-1 text-[11px] text-gray-400">
          <MinusCircle size={11} /> {stats.notExecuted} Not run
        </span>
        <span className="ml-auto text-[11px] font-semibold text-green-700">
          {stats.passRate}% pass rate
        </span>
      </div>

      {/* Progress bar */}
      <div className="flex h-2 rounded-full overflow-hidden gap-px">
        {passBar > 0 && <div className="bg-green-500" style={{ width: `${passBar}%` }} />}
        {failBar > 0 && <div className="bg-red-500" style={{ width: `${failBar}%` }} />}
        {blockedBar > 0 && <div className="bg-orange-400" style={{ width: `${blockedBar}%` }} />}
        {neBar > 0 && <div className="bg-gray-200" style={{ width: `${neBar}%` }} />}
      </div>

      {/* Execution list */}
      {expanded && stats.executions.length > 0 && (
        <div className="space-y-1 mt-1 max-h-40 overflow-y-auto pr-1">
          {stats.executions.map((exec) => (
            <div key={exec.id} className="flex items-center gap-2 text-[11px]">
              <span
                className={cn(
                  'px-1.5 py-0.5 rounded text-[10px] font-medium shrink-0',
                  testStatusColor(exec.status.name)
                )}
              >
                {exec.status.name}
              </span>
              <span className="font-mono text-blue-600 shrink-0">{exec.testCaseKey}</span>
              <span className="text-gray-600 truncate">{exec.testCaseName ?? '—'}</span>
              {exec.testCycleName && (
                <span className="text-gray-400 shrink-0 ml-auto">{exec.testCycleName}</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── Pipeline Panel ───────────────────────────────────────────────────────────

function PipelinePanel({ stages }: { stages: DeploymentStage[] }) {
  return (
    <div className="flex items-center gap-1.5">
      <Rocket size={13} className="text-gray-400 shrink-0" />
      {stages.map((stage, idx) => (
        <div key={stage.name} className="flex items-center gap-1">
          <div
            className={cn(
              'flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium',
              stageColor(stage.status)
            )}
            title={stage.details ?? stage.label}
          >
            {stage.status === 'success' && <CheckCircle2 size={10} />}
            {stage.status === 'failed' && <XCircle size={10} />}
            {stage.status === 'in_progress' && <Clock size={10} />}
            {stage.label}
          </div>
          {idx < stages.length - 1 && (
            <ChevronRight size={10} className="text-gray-300" />
          )}
        </div>
      ))}
    </div>
  )
}

// ─── Blocker Row ──────────────────────────────────────────────────────────────

function LinkRefRow({ ref: linkRef }: { ref: IssueLinkRef }) {
  const { jiraBaseUrl } = useSettingsStore()
  const jiraUrl = jiraBaseUrl
    ? `${jiraBaseUrl.replace(/\/$/, '')}/browse/${linkRef.issueKey}`
    : null

  return (
    <div className="flex items-center gap-2 text-xs py-0.5">
      <span className={cn('px-1.5 py-0.5 rounded border text-[10px]', statusColor(linkRef.issueStatus))}>
        {linkRef.issueStatus}
      </span>
      {jiraUrl ? (
        <a
          href={jiraUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="font-mono text-blue-600 hover:underline shrink-0"
        >
          {linkRef.issueKey}
        </a>
      ) : (
        <span className="font-mono text-blue-600">{linkRef.issueKey}</span>
      )}
      <span className="text-gray-600 truncate">{linkRef.issueSummary}</span>
      <span className="text-gray-400 text-[10px] shrink-0">
        [{linkRef.type} · {linkRef.direction}]
      </span>
    </div>
  )
}

// ─── Story Execution Card ─────────────────────────────────────────────────────

function StoryCard({
  data,
  testStats,
}: {
  data: StoryExecutionData
  testStats: ZephyrTestStats | null
}) {
  const [expanded, setExpanded] = useState(true)
  const { story, devCards, testCards, devopsCards, otherSubtasks, blockers, isBlocking, linkedIssues, pipeline } = data

  const isBlocked = blockers.length > 0
  const isDone =
    story.statusCategory === 'Done'
  const isInProgress = story.statusCategory === 'In Progress'

  const borderColor = isBlocked
    ? 'border-red-300'
    : isDone
    ? 'border-green-300'
    : isInProgress
    ? 'border-blue-300'
    : 'border-gray-200'

  const headerBg = isBlocked
    ? 'bg-red-50'
    : isDone
    ? 'bg-green-50'
    : isInProgress
    ? 'bg-blue-50'
    : 'bg-gray-50'

  return (
    <div className={cn('rounded-xl border-2 overflow-hidden', borderColor)}>
      {/* Story header */}
      <div
        className={cn(
          'flex items-start gap-3 px-4 py-3 cursor-pointer select-none',
          headerBg
        )}
        onClick={() => setExpanded((e) => !e)}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {expanded ? <ChevronDown size={16} className="shrink-0 text-gray-500" /> : <ChevronRight size={16} className="shrink-0 text-gray-500" />}
          <div className={cn('w-2.5 h-2.5 rounded-full shrink-0 mt-0.5', priorityDot(story.priority))} />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-sm font-semibold text-blue-700">{story.key}</span>
              <span className={cn('text-xs px-2 py-0.5 rounded-full border font-medium', statusColor(story.status))}>
                {story.status}
              </span>
              {isBlocked && (
                <span className="flex items-center gap-1 text-[11px] text-red-600 font-medium">
                  <AlertTriangle size={11} /> BLOCKED
                </span>
              )}
              {story.storyPoints != null && (
                <span className="text-[11px] font-semibold text-gray-500 bg-white rounded px-1.5 border">
                  {story.storyPoints}pts
                </span>
              )}
            </div>
            <p className="text-sm text-gray-800 font-medium mt-0.5 leading-snug">{story.summary}</p>
            {story.assignee && (
              <p className="text-xs text-gray-500 mt-0.5 flex items-center gap-1">
                <Users size={11} /> {story.assignee.displayName}
              </p>
            )}
          </div>
        </div>

        {/* Summary icons */}
        <div className="flex items-center gap-3 shrink-0">
          {devCards.length > 0 && (
            <span className="flex items-center gap-1 text-[11px] text-slate-600">
              <GitBranch size={11} /> {devCards.length}
            </span>
          )}
          {testCards.length + (testStats?.total ?? 0) > 0 && (
            <span className="flex items-center gap-1 text-[11px] text-purple-600">
              <FlaskConical size={11} /> {testStats?.total ?? testCards.length}
            </span>
          )}
          {devopsCards.length > 0 && (
            <span className="flex items-center gap-1 text-[11px] text-orange-600">
              <Rocket size={11} /> {devopsCards.length}
            </span>
          )}
          {blockers.length > 0 && (
            <span className="flex items-center gap-1 text-[11px] text-red-600 font-semibold">
              <AlertCircle size={11} /> {blockers.length}
            </span>
          )}
        </div>
      </div>

      {/* Expanded content */}
      {expanded && (
        <div className="px-4 py-3 bg-white space-y-4">
          {/* Pipeline */}
          {pipeline && (
            <div>
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide mb-1.5">
                Deployment Pipeline
              </p>
              <PipelinePanel stages={pipeline.stages} />
            </div>
          )}

          {/* Dev, Test, DevOps cards in grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Dev Cards */}
            <div>
              <p className="text-[11px] font-semibold text-slate-600 uppercase tracking-wide mb-1.5 flex items-center gap-1">
                <GitBranch size={11} /> Development ({devCards.length})
              </p>
              {devCards.length === 0 ? (
                <p className="text-xs text-gray-400">No dev cards</p>
              ) : (
                <div className="space-y-1">
                  {devCards.map((c) => (
                    <IssueCard key={c.id} issue={c} compact />
                  ))}
                </div>
              )}
            </div>

            {/* Test Cards */}
            <div>
              <p className="text-[11px] font-semibold text-purple-600 uppercase tracking-wide mb-1.5 flex items-center gap-1">
                <FlaskConical size={11} /> Testing ({testCards.length})
              </p>
              {testCards.length === 0 ? (
                <p className="text-xs text-gray-400">No test cards</p>
              ) : (
                <div className="space-y-1">
                  {testCards.map((c) => (
                    <IssueCard key={c.id} issue={c} compact />
                  ))}
                </div>
              )}
            </div>

            {/* DevOps Cards */}
            <div>
              <p className="text-[11px] font-semibold text-orange-600 uppercase tracking-wide mb-1.5 flex items-center gap-1">
                <Rocket size={11} /> DevOps ({devopsCards.length})
              </p>
              {devopsCards.length === 0 ? (
                <p className="text-xs text-gray-400">No DevOps cards</p>
              ) : (
                <div className="space-y-1">
                  {devopsCards.map((c) => (
                    <IssueCard key={c.id} issue={c} compact />
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Other subtasks */}
          {otherSubtasks.length > 0 && (
            <div>
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide mb-1.5">
                Other Cards ({otherSubtasks.length})
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-1">
                {otherSubtasks.map((c) => (
                  <IssueCard key={c.id} issue={c} compact />
                ))}
              </div>
            </div>
          )}

          {/* Zephyr test executions */}
          <div>
            <p className="text-[11px] font-semibold text-purple-600 uppercase tracking-wide mb-1.5 flex items-center gap-1">
              <FlaskConical size={11} /> Zephyr Test Execution
            </p>
            <ZephyrPanel stats={testStats} />
          </div>

          {/* Blockers */}
          {blockers.length > 0 && (
            <div>
              <p className="text-[11px] font-semibold text-red-600 uppercase tracking-wide mb-1.5 flex items-center gap-1">
                <AlertCircle size={11} /> Blockers ({blockers.length})
              </p>
              <div className="space-y-0.5 pl-1 border-l-2 border-red-200">
                {blockers.map((ref) => (
                  <LinkRefRow key={`${ref.issueKey}-${ref.direction}`} ref={ref} />
                ))}
              </div>
            </div>
          )}

          {/* Is blocking */}
          {isBlocking.length > 0 && (
            <div>
              <p className="text-[11px] font-semibold text-orange-600 uppercase tracking-wide mb-1.5 flex items-center gap-1">
                <AlertTriangle size={11} /> This Story Is Blocking ({isBlocking.length})
              </p>
              <div className="space-y-0.5 pl-1 border-l-2 border-orange-200">
                {isBlocking.map((ref) => (
                  <LinkRefRow key={`${ref.issueKey}-${ref.direction}`} ref={ref} />
                ))}
              </div>
            </div>
          )}

          {/* Other linked issues */}
          {linkedIssues.filter((l) => l.type.toLowerCase() !== 'blocks' && !blockers.includes(l) && !isBlocking.includes(l)).length > 0 && (
            <div>
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide mb-1.5 flex items-center gap-1">
                <Link2 size={11} /> Linked Issues
              </p>
              <div className="space-y-0.5 pl-1 border-l-2 border-gray-200">
                {linkedIssues
                  .filter((l) => !blockers.includes(l) && !isBlocking.includes(l))
                  .map((ref) => (
                    <LinkRefRow key={`${ref.issueKey}-${ref.direction}`} ref={ref} />
                  ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ─── Summary Header Stats ─────────────────────────────────────────────────────

function SummaryStats({
  stories,
  testStatsMap,
}: {
  stories: StoryExecutionData[]
  testStatsMap: Map<string, ZephyrTestStats>
}) {
  const total = stories.length
  const done = stories.filter((s) => s.story.statusCategory === 'Done').length
  const inProgress = stories.filter((s) => s.story.statusCategory === 'In Progress').length
  const blocked = stories.filter((s) => s.blockers.length > 0).length
  const allExec = Array.from(testStatsMap.values())
  const totalTests = allExec.reduce((a, s) => a + s.total, 0)
  const passedTests = allExec.reduce((a, s) => a + s.passed, 0)
  const failedTests = allExec.reduce((a, s) => a + s.failed, 0)
  const deployedToProd = stories.filter(
    (s) => s.pipeline?.overallStatus === 'green'
  ).length

  const stats = [
    { label: 'Total Stories', value: total, icon: Layers, color: 'text-slate-600', bg: 'bg-slate-50' },
    { label: 'Done', value: done, icon: CheckCircle2, color: 'text-green-600', bg: 'bg-green-50' },
    { label: 'In Progress', value: inProgress, icon: Clock, color: 'text-blue-600', bg: 'bg-blue-50' },
    { label: 'Blocked', value: blocked, icon: AlertCircle, color: 'text-red-600', bg: 'bg-red-50' },
    { label: 'Tests Run', value: totalTests, icon: FlaskConical, color: 'text-purple-600', bg: 'bg-purple-50' },
    { label: 'Tests Passed', value: passedTests, icon: CheckCircle2, color: 'text-green-600', bg: 'bg-green-50' },
    { label: 'Tests Failed', value: failedTests, icon: XCircle, color: 'text-red-600', bg: 'bg-red-50' },
    { label: 'In Production', value: deployedToProd, icon: Rocket, color: 'text-orange-600', bg: 'bg-orange-50' },
  ]

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
      {stats.map((s) => (
        <div key={s.label} className={cn('rounded-lg p-3 text-center', s.bg)}>
          <s.icon size={16} className={cn('mx-auto mb-1', s.color)} />
          <p className={cn('text-xl font-bold', s.color)}>{s.value}</p>
          <p className="text-[10px] text-gray-500 leading-tight">{s.label}</p>
        </div>
      ))}
    </div>
  )
}

// ─── Filter Controls ──────────────────────────────────────────────────────────

type FilterType = 'all' | 'blocked' | 'in_progress' | 'done' | 'not_tested' | 'not_deployed'

function FilterBar({
  active,
  onChange,
  counts,
}: {
  active: FilterType
  onChange: (f: FilterType) => void
  counts: Record<FilterType, number>
}) {
  const filters: { id: FilterType; label: string; color: string }[] = [
    { id: 'all', label: 'All', color: 'bg-slate-600' },
    { id: 'blocked', label: 'Blocked', color: 'bg-red-500' },
    { id: 'in_progress', label: 'In Progress', color: 'bg-blue-500' },
    { id: 'done', label: 'Done', color: 'bg-green-500' },
    { id: 'not_tested', label: 'Not Fully Tested', color: 'bg-purple-500' },
    { id: 'not_deployed', label: 'Not Deployed', color: 'bg-orange-500' },
  ]
  return (
    <div className="flex flex-wrap gap-2">
      {filters.map((f) => (
        <button
          key={f.id}
          onClick={() => onChange(f.id)}
          className={cn(
            'flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-colors border',
            active === f.id
              ? `${f.color} text-white border-transparent`
              : 'bg-white text-gray-600 border-gray-200 hover:border-gray-400'
          )}
        >
          {f.label}
          <span
            className={cn(
              'rounded-full px-1.5 py-0.5 text-[10px] font-bold',
              active === f.id ? 'bg-white/20' : 'bg-gray-100 text-gray-500'
            )}
          >
            {counts[f.id]}
          </span>
        </button>
      ))}
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export function EpicExecutionReportPage() {
  const { epicKey } = useParams<{ epicKey: string }>()
  const navigate = useNavigate()
  const { jiraBaseUrl } = useSettingsStore()

  const [filter, setFilter] = useState<FilterType>('all')
  const [search, setSearch] = useState('')

  const { data: stories, allIssues, isLoading, error, usingFallback } = useEpicExecution(epicKey ?? null)

  // Collect all story keys for Zephyr query
  const storyKeys = useMemo(() => stories.map((s) => s.story.key), [stories])
  const { data: testStatsMap = new Map(), isLoading: loadingZephyr } = useZephyrTestStats(storyKeys)

  // Merge Zephyr stats into stories
  const enrichedStories = useMemo(
    () =>
      stories.map((s) => ({
        ...s,
        testStats: testStatsMap.get(s.story.key) ?? null,
      })),
    [stories, testStatsMap]
  )

  const filterCounts = useMemo((): Record<FilterType, number> => {
    return {
      all: enrichedStories.length,
      blocked: enrichedStories.filter((s) => s.blockers.length > 0).length,
      in_progress: enrichedStories.filter((s) => s.story.statusCategory === 'In Progress').length,
      done: enrichedStories.filter((s) => s.story.statusCategory === 'Done').length,
      not_tested: enrichedStories.filter(
        (s) => !s.testStats || s.testStats.notExecuted > 0 || s.testStats.failed > 0
      ).length,
      not_deployed: enrichedStories.filter(
        (s) => !s.pipeline || s.pipeline.overallStatus !== 'green'
      ).length,
    }
  }, [enrichedStories])

  const filteredStories = useMemo(() => {
    let list = enrichedStories
    if (search.trim()) {
      const q = search.toLowerCase()
      list = list.filter(
        (s) =>
          s.story.key.toLowerCase().includes(q) ||
          s.story.summary.toLowerCase().includes(q) ||
          s.story.assignee?.displayName.toLowerCase().includes(q)
      )
    }
    switch (filter) {
      case 'blocked':
        return list.filter((s) => s.blockers.length > 0)
      case 'in_progress':
        return list.filter((s) => s.story.statusCategory === 'In Progress')
      case 'done':
        return list.filter((s) => s.story.statusCategory === 'Done')
      case 'not_tested':
        return list.filter(
          (s) => !s.testStats || s.testStats.notExecuted > 0 || s.testStats.failed > 0
        )
      case 'not_deployed':
        return list.filter((s) => !s.pipeline || s.pipeline.overallStatus !== 'green')
      default:
        return list
    }
  }, [enrichedStories, filter, search])

  const epicName = allIssues[0]?.epicName ?? epicKey ?? '—'
  const epicJiraUrl = jiraBaseUrl && epicKey
    ? `${jiraBaseUrl.replace(/\/$/, '')}/browse/${epicKey}`
    : null

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <button
            onClick={() => navigate(`/epics/${epicKey}`)}
            className="mt-0.5 text-gray-400 hover:text-gray-700 transition-colors"
          >
            <ArrowLeft size={20} />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <BarChart3 size={20} className="text-blue-600" />
              <h1 className="text-xl font-bold text-gray-900">Epic Execution Dashboard</h1>
              {epicJiraUrl && (
                <a href={epicJiraUrl} target="_blank" rel="noopener noreferrer" className="text-gray-400 hover:text-blue-600">
                  <ExternalLink size={14} />
                </a>
              )}
            </div>
            <p className="text-sm text-gray-500 mt-0.5">
              <span className="font-mono text-blue-600">{epicKey}</span>
              {' · '}
              <span className="text-gray-700">{epicName}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {loadingZephyr && (
            <span className="flex items-center gap-1 text-xs text-purple-500">
              <RefreshCw size={12} className="animate-spin" /> Zephyr…
            </span>
          )}
          <Badge variant="outline" className="text-xs">
            {enrichedStories.length} stories
          </Badge>
        </div>
      </div>

      {/* Loading */}
      {isLoading && (
        <div className="flex items-center justify-center py-20 text-gray-400 gap-3">
          <RefreshCw size={20} className="animate-spin" />
          <span>Loading epic execution data…</span>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 flex items-start gap-3">
          <AlertCircle size={18} className="text-red-500 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-red-700">Failed to load epic data</p>
            <p className="text-xs text-red-600 mt-0.5">
              {error instanceof Error ? error.message : 'Unknown error'}
            </p>
          </div>
        </div>
      )}

      {!isLoading && !error && enrichedStories.length > 0 && (
        <>
          {/* Fallback notice */}
          {usingFallback && (
            <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-3 flex items-start gap-2 text-xs text-yellow-800">
              <AlertTriangle size={14} className="shrink-0 mt-0.5 text-yellow-500" />
              <span>
                <strong>Limited data:</strong> The Jira search API returned a permissions error for this epic.
                Showing issues from the board cache — sub-tasks and issue links may be incomplete.
              </span>
            </div>
          )}

          {/* Summary stats */}
          <SummaryStats stories={enrichedStories} testStatsMap={testStatsMap} />

          {/* Filter bar + search */}
          <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
            <FilterBar active={filter} onChange={setFilter} counts={filterCounts} />
            <input
              type="search"
              placeholder="Search stories…"
              className="ml-auto px-3 py-1.5 text-sm border rounded-lg outline-none focus:ring-2 focus:ring-blue-300 w-full sm:w-56"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {/* Story cards */}
          <div className="space-y-4">
            {filteredStories.length === 0 ? (
              <div className="text-center py-10 text-gray-400 text-sm">
                No stories match the current filter.
              </div>
            ) : (
              filteredStories.map((data) => (
                <StoryCard
                  key={data.story.id}
                  data={data}
                  testStats={data.testStats}
                />
              ))
            )}
          </div>
        </>
      )}

      {!isLoading && !error && enrichedStories.length === 0 && (
        <div className="text-center py-16 text-gray-400">
          <Layers size={40} className="mx-auto mb-3 opacity-40" />
          <p className="text-sm">No stories found for this epic.</p>
          <p className="text-xs mt-1 text-gray-300">
            Make sure issues are linked to epic{' '}
            <span className="font-mono">{epicKey}</span>.
          </p>
        </div>
      )}
    </div>
  )
}
