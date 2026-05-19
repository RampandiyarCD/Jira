import { useMemo, useState, useEffect } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { format, differenceInDays } from 'date-fns'
import type { ColDef, ICellRendererParams, ValueGetterParams } from 'ag-grid-community'
import { AgGridReact } from 'ag-grid-react'
import {
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
  Clock,
  TrendingUp,
  Package,
  Users,
  Timer,
  Activity,
  X,
  GitBranch,
  RefreshCw,
  BarChart3,
  FileText,
} from 'lucide-react'
import { useSettingsStore } from '@/store/settingsStore'
import { useBoardAllIssues } from '@/hooks/useJira'
import { calcEpicMetrics } from '@/analytics/epicAnalytics'
import { calcSprintMetrics } from '@/analytics/sprintAnalytics'
import { deriveEpicsFromIssues, healthScoreColor } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { RiskBadge } from '@/components/StatusBadge'
import { TicketTestReport } from '@/components/TicketTestReport'
import { useTicketZephyrCheck } from '@/hooks/useTicketZephyrCheck'
import type { JiraIssue } from '@/models'

// ─── Helpers ─────────────────────────────────────────────────────────────────

function statusColor(status: string) {
  const s = status.toLowerCase()
  if (s.includes('done') || s.includes('closed') || s.includes('resolved')) return 'bg-green-100 text-green-700'
  if (s.includes('progress') || s.includes('review') || s.includes('testing')) return 'bg-blue-100 text-blue-700'
  if (s.includes('block')) return 'bg-red-100 text-red-700'
  return 'bg-gray-100 text-gray-600'
}

function priorityColor(p: string) {
  const lp = p?.toLowerCase()
  if (lp === 'highest' || lp === 'critical') return 'text-red-600'
  if (lp === 'high') return 'text-orange-500'
  if (lp === 'medium') return 'text-yellow-600'
  return 'text-gray-400'
}

function daysOpen(issue: JiraIssue): number {
  const end = issue.resolutionDate ?? new Date()
  return differenceInDays(end, issue.created)
}

// ─── Issue Drawer ─────────────────────────────────────────────────────────────

function IssueDrawer({ issue, onClose }: { issue: JiraIssue | null; onClose: () => void }) {
  const [showTestReport, setShowTestReport] = useState(false)
  const { hasZephyr, isChecking } = useTicketZephyrCheck(issue)

  // Lock body scroll when drawer is open
  useEffect(() => {
    if (!issue) return
    
    // Prevent body scroll and account for scrollbar width
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth
    document.body.style.overflow = 'hidden'
    document.body.style.paddingRight = `${scrollbarWidth}px`
    
    return () => {
      document.body.style.overflow = ''
      document.body.style.paddingRight = ''
    }
  }, [issue])

  // Handle Escape key
  useEffect(() => {
    if (!issue) return
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [issue, onClose])

  if (!issue) return null

  const open = daysOpen(issue)
  const isDone = issue.statusCategory === 'Done'

  const statusChanges = issue.changelog.flatMap((entry) =>
    entry.items
      .filter((item) => item.field === 'status')
      .map((item) => ({
        from: item.fromString ?? '—',
        to: item.toString ?? '—',
        by: entry.author.displayName,
        at: new Date(entry.created),
      }))
  )

  const assigneeChanges = issue.changelog.flatMap((entry) =>
    entry.items
      .filter((item) => item.field === 'assignee')
      .map((item) => ({
        from: item.fromString ?? 'Unassigned',
        to: item.toString ?? 'Unassigned',
        by: entry.author.displayName,
        at: new Date(entry.created),
      }))
  )

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/30 z-40"
        onClick={onClose}
        onWheel={(e) => e.preventDefault()}
        onTouchMove={(e) => e.preventDefault()}
      />
      {/* Drawer */}
      <div className="fixed top-0 right-0 h-full w-full max-w-xl bg-white shadow-2xl z-50 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-6 py-4 border-b border-gray-200 shrink-0">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-base font-bold text-blue-600">{issue.key}</span>
              <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${statusColor(issue.status)}`}>{issue.status}</span>
              {issue.priority && (
                <span className={`text-xs font-semibold ${priorityColor(issue.priority)}`}>{issue.priority}</span>
              )}
              {isDone && <CheckCircle2 className="h-4 w-4 text-green-500" />}
            </div>
            <p className="text-sm font-medium text-gray-800 mt-1 leading-snug">{issue.summary}</p>
            {hasZephyr && (
              <div className="mt-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setShowTestReport(true)}
                  className="gap-2"
                  disabled={isChecking}
                >
                  <FileText className="h-4 w-4" />
                  Generate Test Report
                </Button>
              </div>
            )}
          </div>
          <button onClick={onClose} className="shrink-0 text-gray-400 hover:text-gray-700 transition-colors mt-0.5">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-5">

          {/* Key details grid */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-gray-50 rounded-lg p-3">
              <div className="text-xs text-gray-400 mb-0.5">Type</div>
              <div className="text-sm font-medium text-gray-800">{issue.issueType}</div>
            </div>
            <div className="bg-gray-50 rounded-lg p-3">
              <div className="text-xs text-gray-400 mb-0.5">Assignee</div>
              <div className="text-sm font-medium text-gray-800">{issue.assignee?.displayName ?? 'Unassigned'}</div>
            </div>
            <div className="bg-gray-50 rounded-lg p-3">
              <div className="text-xs text-gray-400 mb-0.5">Reporter</div>
              <div className="text-sm font-medium text-gray-800">{issue.reporter?.displayName ?? '—'}</div>
            </div>
            <div className="bg-gray-50 rounded-lg p-3">
              <div className="text-xs text-gray-400 mb-0.5">Story Points</div>
              <div className="text-sm font-medium text-gray-800">{issue.storyPoints ?? '—'}</div>
            </div>
            <div className="bg-gray-50 rounded-lg p-3">
              <div className="text-xs text-gray-400 mb-0.5">Created</div>
              <div className="text-sm font-medium text-gray-800">{format(issue.created, 'MMM d, yyyy')}</div>
            </div>
            <div className="bg-gray-50 rounded-lg p-3">
              <div className="text-xs text-gray-400 mb-0.5">{isDone ? 'Resolved' : 'Updated'}</div>
              <div className="text-sm font-medium text-gray-800">
                {issue.resolutionDate
                  ? format(issue.resolutionDate, 'MMM d, yyyy')
                  : format(issue.updated, 'MMM d, yyyy')}
              </div>
            </div>
            <div className="bg-gray-50 rounded-lg p-3">
              <div className="text-xs text-gray-400 mb-0.5">{isDone ? 'Days to Resolve' : 'Days Open'}</div>
              <div className={`text-sm font-medium ${isDone ? 'text-green-600' : 'text-gray-800'}`}>{open} days</div>
            </div>
            {issue.cycleTimeHours != null && (
              <div className="bg-gray-50 rounded-lg p-3">
                <div className="text-xs text-gray-400 mb-0.5">Cycle Time</div>
                <div className="text-sm font-medium text-gray-800">{Math.round(issue.cycleTimeHours)}h</div>
              </div>
            )}
            {issue.leadTimeHours != null && (
              <div className="bg-gray-50 rounded-lg p-3">
                <div className="text-xs text-gray-400 mb-0.5">Lead Time</div>
                <div className="text-sm font-medium text-gray-800">{Math.round(issue.leadTimeHours)}h</div>
              </div>
            )}
            {issue.blockedDurationHours > 0 && (
              <div className="bg-red-50 rounded-lg p-3 border border-red-100">
                <div className="text-xs text-red-400 mb-0.5">Blocked Duration</div>
                <div className="text-sm font-medium text-red-600">{Math.round(issue.blockedDurationHours)}h</div>
              </div>
            )}
            {issue.reopenCount > 0 && (
              <div className="bg-orange-50 rounded-lg p-3 border border-orange-100">
                <div className="text-xs text-orange-400 mb-0.5 flex items-center gap-1"><RefreshCw className="h-3 w-3" /> Reopened</div>
                <div className="text-sm font-medium text-orange-600">{issue.reopenCount}x</div>
              </div>
            )}
            {issue.spilloverCount > 0 && (
              <div className="bg-yellow-50 rounded-lg p-3 border border-yellow-100">
                <div className="text-xs text-yellow-600 mb-0.5">Spillover</div>
                <div className="text-sm font-medium text-yellow-700">{issue.spilloverCount} sprint{issue.spilloverCount > 1 ? 's' : ''}</div>
              </div>
            )}
          </div>

          {/* Labels & Components */}
          {issue.labels.length > 0 && (
            <div>
              <div className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">Labels</div>
              <div className="flex flex-wrap gap-1.5">
                {issue.labels.map((l) => (
                  <span key={l} className="text-xs px-2 py-0.5 bg-blue-50 text-blue-700 rounded-full">{l}</span>
                ))}
              </div>
            </div>
          )}

          {issue.components.length > 0 && (
            <div>
              <div className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">Components</div>
              <div className="flex flex-wrap gap-1.5">
                {issue.components.map((c) => (
                  <span key={c} className="text-xs px-2 py-0.5 bg-purple-50 text-purple-700 rounded-full">{c}</span>
                ))}
              </div>
            </div>
          )}

          {/* Blockers */}
          {issue.blockers.length > 0 && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3">
              <div className="text-xs font-semibold text-red-500 uppercase tracking-wide mb-2 flex items-center gap-1">
                <AlertCircle className="h-3.5 w-3.5" /> Blocked By
              </div>
              <div className="flex flex-wrap gap-1.5">
                {issue.blockers.map((b) => (
                  <span key={b} className="text-xs font-medium text-red-700 bg-red-100 px-2 py-0.5 rounded">{b}</span>
                ))}
              </div>
            </div>
          )}

          {/* Status History */}
          {statusChanges.length > 0 && (
            <div>
              <div className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2 flex items-center gap-1">
                <GitBranch className="h-3.5 w-3.5" /> Status History
              </div>
              <div className="space-y-2">
                {statusChanges.map((c, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs">
                    <span className="text-gray-400 w-28 shrink-0">{format(c.at, 'MMM d, HH:mm')}</span>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${statusColor(c.from)}`}>{c.from}</span>
                    <span className="text-gray-400">→</span>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${statusColor(c.to)}`}>{c.to}</span>
                    <span className="text-gray-500 truncate">by {c.by}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Assignee History */}
          {assigneeChanges.length > 0 && (
            <div>
              <div className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2 flex items-center gap-1">
                <Users className="h-3.5 w-3.5" /> Assignee History
              </div>
              <div className="space-y-2">
                {assigneeChanges.map((c, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs">
                    <span className="text-gray-400 w-28 shrink-0">{format(c.at, 'MMM d, HH:mm')}</span>
                    <span className="font-medium text-gray-700">{c.from}</span>
                    <span className="text-gray-400">→</span>
                    <span className="font-medium text-gray-700">{c.to}</span>
                    <span className="text-gray-500 truncate">by {c.by}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {statusChanges.length === 0 && assigneeChanges.length === 0 && (
            <p className="text-xs text-gray-400 text-center py-4">No changelog recorded for this issue.</p>
          )}
        </div>
      </div>
      
      {/* Test Report Modal */}
      {showTestReport && (
        <TicketTestReport
          issue={issue}
          onClose={() => setShowTestReport(false)}
        />
      )}
    </>
  )
}

// ─── Column Defs ─────────────────────────────────────────────────────────────

function buildColDefs(): ColDef<JiraIssue>[] {
  return [
    {
      headerName: 'Ticket ID',
      field: 'key',
      width: 120,
      pinned: 'left',
      cellRenderer: (p: ICellRendererParams<JiraIssue>) => (
        <span className="text-sm font-semibold text-blue-600">{p.value}</span>
      ),
    },
    {
      headerName: 'Type',
      field: 'issueType',
      width: 110,
    },
    {
      headerName: 'Summary',
      field: 'summary',
      flex: 3,
      minWidth: 220,
      cellRenderer: (p: ICellRendererParams<JiraIssue>) => (
        <span className="text-sm text-gray-800 line-clamp-1">{p.value}</span>
      ),
    },
    {
      headerName: 'Status',
      field: 'status',
      width: 140,
      cellRenderer: (p: ICellRendererParams<JiraIssue>) => (
        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${statusColor(p.value as string)}`}>
          {p.value}
        </span>
      ),
    },
    {
      headerName: 'Priority',
      field: 'priority',
      width: 110,
      cellRenderer: (p: ICellRendererParams<JiraIssue>) => (
        <span className={`text-xs font-semibold ${priorityColor(p.value as string)}`}>{p.value ?? '—'}</span>
      ),
    },
    {
      headerName: 'Assignee',
      field: 'assignee',
      width: 160,
      valueGetter: (p: ValueGetterParams<JiraIssue>) => p.data?.assignee?.displayName ?? 'Unassigned',
    },
    {
      headerName: 'Story Pts',
      field: 'storyPoints',
      width: 100,
      type: 'numericColumn',
      valueFormatter: (p) => p.value != null ? String(p.value) : '—',
    },
    {
      headerName: 'Days Open',
      width: 110,
      type: 'numericColumn',
      valueGetter: (p: ValueGetterParams<JiraIssue>) => p.data ? daysOpen(p.data) : null,
      cellRenderer: (p: ICellRendererParams<JiraIssue>) => {
        const isDone = p.data?.statusCategory === 'Done'
        return (
          <span className={isDone ? 'text-green-600 font-medium' : 'text-gray-700'}>
            {p.value}d {isDone ? '✓' : ''}
          </span>
        )
      },
    },
    {
      headerName: 'Created',
      field: 'created',
      width: 130,
      valueFormatter: (p) => p.value ? format(p.value as Date, 'MMM d, yyyy') : '—',
    },
    {
      headerName: 'Resolved',
      field: 'resolutionDate',
      width: 130,
      valueFormatter: (p) => p.value ? format(p.value as Date, 'MMM d, yyyy') : '—',
    },
    {
      headerName: 'Blocked By',
      field: 'blockers',
      width: 180,
      valueGetter: (p: ValueGetterParams<JiraIssue>) => {
        const blockers = p.data?.blockers ?? []
        return blockers.length > 0 ? blockers.join(', ') : ''
      },
      cellRenderer: (p: ICellRendererParams<JiraIssue>) => {
        const blockers = p.data?.blockers ?? []
        if (!blockers.length) return <span className="text-gray-300">—</span>
        return (
          <div className="flex flex-wrap gap-1">
            {blockers.map((b) => (
              <span key={b} className="text-xs font-medium text-red-600 bg-red-50 px-1.5 py-0.5 rounded">
                {b}
              </span>
            ))}
          </div>
        )
      },
    },
    {
      headerName: 'Blocked (h)',
      field: 'blockedDurationHours',
      width: 110,
      type: 'numericColumn',
      cellRenderer: (p: ICellRendererParams<JiraIssue>) => {
        const h = p.data?.blockedDurationHours ?? 0
        return h > 0
          ? <span className="text-red-500 font-medium">{Math.round(h)}h</span>
          : <span className="text-gray-300">—</span>
      },
    },
    {
      headerName: 'Reopens',
      field: 'reopenCount',
      width: 100,
      type: 'numericColumn',
      valueFormatter: (p) => p.value > 0 ? String(p.value) : '—',
    },
  ]
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export function EpicDetailPage() {
  const { epicKey } = useParams<{ epicKey: string }>()
  const navigate = useNavigate()
  const { selectedBoardId } = useSettingsStore()
  const { data: allIssues = [], isLoading, sprints } = useBoardAllIssues(selectedBoardId)

  const epics = useMemo(() => deriveEpicsFromIssues(allIssues), [allIssues])
  const epic = useMemo(() => epics.find((e) => e.key === epicKey) ?? null, [epics, epicKey])

  const sprintMetricsList = useMemo(
    () => sprints.filter((s) => s.state !== 'future').map((s) => calcSprintMetrics(s, allIssues)),
    [sprints, allIssues]
  )

  const epicIssues = useMemo(
    () => allIssues.filter((i) => i.epicKey === epicKey),
    [allIssues, epicKey]
  )

  const metrics = useMemo(
    () => (epic ? calcEpicMetrics(epic, epicIssues, sprintMetricsList) : null),
    [epic, epicIssues, sprintMetricsList]
  )

  const colDefs = useMemo(() => buildColDefs(), [])

  const [selectedIssue, setSelectedIssue] = useState<JiraIssue | null>(null)
  const [quickFilter, setQuickFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')
  const [priorityFilter, setPriorityFilter] = useState('All')
  const [assigneeFilter, setAssigneeFilter] = useState('All')

  const typeOptions = useMemo(() => ['All', ...Array.from(new Set(epicIssues.map((i) => i.issueType).filter(Boolean))).sort()], [epicIssues])
  const statusOptions = useMemo(() => ['All', ...Array.from(new Set(epicIssues.map((i) => i.status).filter(Boolean))).sort()], [epicIssues])
  const priorityOptions = useMemo(() => ['All', ...Array.from(new Set(epicIssues.map((i) => i.priority).filter(Boolean))).sort()], [epicIssues])
  const assigneeOptions = useMemo(() => ['All', ...Array.from(new Set(epicIssues.map((i) => i.assignee?.displayName ?? 'Unassigned'))).sort()], [epicIssues])

  const filteredIssues = useMemo(() => epicIssues.filter((i) => {
    if (typeFilter !== 'All' && i.issueType !== typeFilter) return false
    if (statusFilter !== 'All' && i.status !== statusFilter) return false
    if (priorityFilter !== 'All' && i.priority !== priorityFilter) return false
    if (assigneeFilter !== 'All' && (i.assignee?.displayName ?? 'Unassigned') !== assigneeFilter) return false
    return true
  }), [epicIssues, typeFilter, statusFilter, priorityFilter, assigneeFilter])

  const assigneeMap = useMemo(() => {
    const map: Record<string, number> = {}
    epicIssues.forEach((i) => {
      const name = i.assignee?.displayName ?? 'Unassigned'
      map[name] = (map[name] ?? 0) + 1
    })
    return Object.entries(map).sort((a, b) => b[1] - a[1])
  }, [epicIssues])

  const avgDays = useMemo(() => {
    if (!epicIssues.length) return 0
    return Math.round(epicIssues.reduce((acc, i) => acc + daysOpen(i), 0) / epicIssues.length)
  }, [epicIssues])

  if (isLoading) {
    return (
      <div className="p-6 space-y-4">
        <div className="h-8 w-48 bg-gray-200 rounded animate-pulse" />
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-14 bg-gray-100 rounded animate-pulse" />
        ))}
      </div>
    )
  }

  if (!epic || !metrics) {
    return (
      <div className="p-6">
        <button onClick={() => navigate('/epics')} className="flex items-center gap-2 text-sm text-gray-500 hover:text-gray-800 mb-6">
          <ArrowLeft className="h-4 w-4" /> Back to Epics
        </button>
        <p className="text-gray-400 text-center mt-20">Epic "{epicKey}" not found.</p>
      </div>
    )
  }

  const { completionPercent, healthScore, deliveryRisk, completionConfidence, estimatedCompletionDate } = metrics
  const totalPts = epicIssues.reduce((s, i) => s + (i.storyPoints ?? 0), 0)
  const donePts = epicIssues.filter((i) => i.statusCategory === 'Done').reduce((s, i) => s + (i.storyPoints ?? 0), 0)

  return (
    <>
      <div className="p-6 space-y-6 max-w-full overflow-x-hidden min-h-0">
      {/* Header */}
      <div>
        <button
          onClick={() => navigate('/epics')}
          className="flex items-center gap-2 text-sm text-gray-500 hover:text-gray-800 mb-4 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Epics
        </button>
        <div className="flex items-center gap-3 flex-wrap">
          <h1 className="text-2xl font-bold text-gray-900">{epic.name}</h1>
          <Badge variant="outline" className="text-xs font-mono">{epic.key}</Badge>
          {epic.done && (
            <span className="flex items-center gap-1 text-xs text-green-600 font-medium bg-green-50 px-2 py-0.5 rounded-full">
              <CheckCircle2 className="h-3.5 w-3.5" /> Done
            </span>
          )}
          <Link
            to={`/epics/${epic.key}/execution`}
            className="ml-auto flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 transition-colors"
          >
            <BarChart3 size={13} />
            Execution Dashboard
          </Link>
        </div>
        <p className="text-sm text-gray-500 mt-1">
          {epicIssues.length} issues · {Math.round(completionPercent)}% complete
          {estimatedCompletionDate && <> · Est. completion {format(estimatedCompletionDate, 'MMM d, yyyy')}</>}
        </p>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-4">
            <div className="flex items-center gap-2 mb-1">
              <TrendingUp className="h-4 w-4 text-blue-500" />
              <span className="text-xs text-gray-500">Progress</span>
            </div>
            <div className="text-2xl font-bold text-gray-900">{Math.round(completionPercent)}%</div>
            <div className="mt-2 w-full bg-gray-100 rounded-full h-1.5">
              <div className="h-1.5 rounded-full bg-blue-500" style={{ width: `${completionPercent}%` }} />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className="flex items-center gap-2 mb-1">
              <Package className="h-4 w-4 text-purple-500" />
              <span className="text-xs text-gray-500">Health Score</span>
            </div>
            <div className={`text-2xl font-bold ${healthScoreColor(healthScore)}`}>{healthScore}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className="flex items-center gap-2 mb-1">
              <AlertCircle className="h-4 w-4 text-orange-500" />
              <span className="text-xs text-gray-500">Risk</span>
            </div>
            <div className="mt-1"><RiskBadge risk={deliveryRisk} /></div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className="flex items-center gap-2 mb-1">
              <Clock className="h-4 w-4 text-indigo-500" />
              <span className="text-xs text-gray-500">Confidence</span>
            </div>
            <div className="text-2xl font-bold text-gray-900">{Math.round(completionConfidence)}%</div>
          </CardContent>
        </Card>
      </div>

      {/* Team, Duration, Story Points Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Team */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Users className="h-4 w-4" /> Team
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {assigneeMap.map(([name, count]) => {
              const percentage = Math.round((count / epicIssues.length) * 100)
              return (
                <div key={name}>
                  <div className="flex items-center justify-between text-sm mb-1">
                    <span className="text-gray-700 truncate">{name}</span>
                    <span className="text-xs text-gray-500 ml-2 shrink-0">{count} ({percentage}%)</span>
                  </div>
                  <div className="w-full bg-gray-100 rounded-full h-1.5">
                    <div className="h-1.5 rounded-full bg-blue-500" style={{ width: `${percentage}%` }} />
                  </div>
                </div>
              )
            })}
            {assigneeMap.length === 0 && <p className="text-xs text-gray-400">No assignments</p>}
          </CardContent>
        </Card>

        {/* Duration */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Timer className="h-4 w-4" /> Duration
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between"><span className="text-gray-500">Avg days/issue</span><span className="font-medium">{avgDays}d</span></div>
            <div className="flex justify-between"><span className="text-gray-500">Total</span><span className="font-medium">{epicIssues.length}</span></div>
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-gray-500">Done</span>
                <span className="font-medium text-green-600">{epicIssues.filter((i) => i.statusCategory === 'Done').length} ({Math.round((epicIssues.filter((i) => i.statusCategory === 'Done').length / epicIssues.length) * 100)}%)</span>
              </div>
              <div className="w-full bg-gray-100 rounded-full h-1.5">
                <div className="h-1.5 rounded-full bg-green-500" style={{ width: `${(epicIssues.filter((i) => i.statusCategory === 'Done').length / epicIssues.length) * 100}%` }} />
              </div>
            </div>
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-gray-500">In Progress</span>
                <span className="font-medium text-blue-600">{epicIssues.filter((i) => i.statusCategory === 'In Progress').length} ({Math.round((epicIssues.filter((i) => i.statusCategory === 'In Progress').length / epicIssues.length) * 100)}%)</span>
              </div>
              <div className="w-full bg-gray-100 rounded-full h-1.5">
                <div className="h-1.5 rounded-full bg-blue-500" style={{ width: `${(epicIssues.filter((i) => i.statusCategory === 'In Progress').length / epicIssues.length) * 100}%` }} />
              </div>
            </div>
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-gray-500">To Do</span>
                <span className="font-medium text-gray-600">{epicIssues.filter((i) => i.statusCategory === 'To Do').length} ({Math.round((epicIssues.filter((i) => i.statusCategory === 'To Do').length / epicIssues.length) * 100)}%)</span>
              </div>
              <div className="w-full bg-gray-100 rounded-full h-1.5">
                <div className="h-1.5 rounded-full bg-gray-400" style={{ width: `${(epicIssues.filter((i) => i.statusCategory === 'To Do').length / epicIssues.length) * 100}%` }} />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Story Points */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Activity className="h-4 w-4" /> Story Points
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between"><span className="text-gray-500">Total</span><span className="font-medium">{totalPts}</span></div>
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-gray-500">Completed</span>
                <span className="font-medium text-green-600">{donePts} ({totalPts > 0 ? Math.round((donePts / totalPts) * 100) : 0}%)</span>
              </div>
              <div className="w-full bg-gray-100 rounded-full h-1.5">
                <div className="h-1.5 rounded-full bg-green-500" style={{ width: `${totalPts > 0 ? (donePts / totalPts) * 100 : 0}%` }} />
              </div>
            </div>
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-gray-500">Remaining</span>
                <span className="font-medium text-orange-500">{totalPts - donePts} ({totalPts > 0 ? Math.round(((totalPts - donePts) / totalPts) * 100) : 0}%)</span>
              </div>
              <div className="w-full bg-gray-100 rounded-full h-1.5">
                <div className="h-1.5 rounded-full bg-orange-500" style={{ width: `${totalPts > 0 ? ((totalPts - donePts) / totalPts) * 100 : 0}%` }} />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Issues Table - Full Width */}
      <div className="min-h-0">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <Package className="h-4 w-4 text-purple-500" />
                Issues
                <Badge variant="secondary">{epicIssues.length}</Badge>
              </CardTitle>
            </CardHeader>

            {/* Filter bar */}
            <div className="px-6 pb-3 flex flex-row items-center gap-3 flex-wrap border-b border-gray-100">
              <input
                type="text"
                placeholder="Search issues…"
                value={quickFilter}
                onChange={(e) => setQuickFilter(e.target.value)}
                className="text-sm border border-gray-200 rounded-md px-3 py-1.5 w-44 focus:outline-none focus:ring-2 focus:ring-blue-400"
              />
              {[
                { label: 'Type', value: typeFilter, set: setTypeFilter, options: typeOptions },
                { label: 'Status', value: statusFilter, set: setStatusFilter, options: statusOptions },
                { label: 'Priority', value: priorityFilter, set: setPriorityFilter, options: priorityOptions },
                { label: 'Assignee', value: assigneeFilter, set: setAssigneeFilter, options: assigneeOptions },
              ].map(({ label, value, set, options }) => (
                <div key={label} className="flex items-center gap-1.5">
                  <span className="text-xs text-gray-400 font-medium">{label}</span>
                  <select
                    value={value}
                    onChange={(e) => set(e.target.value)}
                    className={`text-xs border rounded-md px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-400 cursor-pointer ${
                      value !== 'All' ? 'border-blue-400 bg-blue-50 text-blue-700 font-medium' : 'border-gray-200 bg-white text-gray-600'
                    }`}
                  >
                    {options.map((o) => (
                      <option key={o} value={o}>{o}</option>
                    ))}
                  </select>
                </div>
              ))}
              {(typeFilter !== 'All' || statusFilter !== 'All' || priorityFilter !== 'All' || assigneeFilter !== 'All' || quickFilter) && (
                <button
                  onClick={() => { setTypeFilter('All'); setStatusFilter('All'); setPriorityFilter('All'); setAssigneeFilter('All'); setQuickFilter('') }}
                  className="text-xs text-gray-400 hover:text-gray-700 underline ml-1"
                >
                  Clear filters
                </button>
              )}
            </div>

            <CardContent className="p-0">
              {epicIssues.length === 0 ? (
                <p className="text-sm text-gray-400 text-center py-10">No issues found for this epic.</p>
              ) : (
                <div
                  className="ag-theme-quartz overflow-hidden"
                  style={{ height: Math.min(epicIssues.length * 42 + 48, 560), maxHeight: '560px' }}
                >
                  <AgGridReact<JiraIssue>
                    rowData={filteredIssues}
                    columnDefs={colDefs}
                    domLayout="normal"
                    suppressMovableColumns
                    quickFilterText={quickFilter}
                    rowStyle={{ cursor: 'pointer' }}
                    defaultColDef={{
                      sortable: true,
                      resizable: true,
                      cellStyle: { display: 'flex', alignItems: 'center' },
                    }}
                    onRowClicked={(e) => { if (e.data) setSelectedIssue(e.data) }}
                  />
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <IssueDrawer issue={selectedIssue} onClose={() => setSelectedIssue(null)} />
    </>
  )
}
