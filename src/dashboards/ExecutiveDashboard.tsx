import { useMemo } from 'react'
import { useSettingsStore } from '@/store/settingsStore'
import { useBoardAllIssues, useProjectUsers } from '@/hooks/useJira'
import { calcSprintMetrics, calcSprintHealthScore, movingAverageVelocity, estimateDeliveryConfidence } from '@/analytics/sprintAnalytics'
import { calcEpicMetrics } from '@/analytics/epicAnalytics'
import { calcWorkloadDistribution, findOverloadedMembers } from '@/analytics/teamAnalytics'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { CardSkeleton } from '@/components/ui/skeleton'
import { differenceInDays, format } from 'date-fns'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts'
import { CHART_AXIS_TICK, CHART_GRID_PROPS } from '@/lib/constants'
import type { JiraIssue, SprintMetrics, TeamMemberMetrics } from '@/models'
import { Clock, Flame, TrendingUp, Users, Zap, Target, AlertCircle } from 'lucide-react'
import { deriveEpicsFromIssues, healthScoreColor } from '@/lib/utils'

function SprintHealthWidget({ metrics }: { metrics: SprintMetrics }) {
  const score = calcSprintHealthScore(metrics)
  const color = healthScoreColor(score)

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle>Sprint Health</CardTitle>
          <Zap size={16} className="text-blue-500" />
        </div>
        <p className="text-xs text-gray-500 truncate">{metrics.sprint.name}</p>
      </CardHeader>
      <CardContent>
        <div className={`text-4xl font-bold ${color}`}>{score}</div>
        <div className="text-xs text-gray-500 mb-3">/100</div>
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="flex justify-between">
            <span className="text-gray-500">Completion</span>
            <span className="font-medium">{Math.round(metrics.completionRate * 100)}%</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500">Spillover</span>
            <span className="font-medium text-orange-600">{Math.round(metrics.spilloverRate * 100)}%</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500">Blockers</span>
            <span className="font-medium text-red-600">{metrics.blockerCount}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500">Scope Creep</span>
            <span className="font-medium">{Math.round(metrics.scopeCreepPercent * 100)}%</span>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

function DeliveryConfidenceWidget({
  metrics,
  activeSprint,
}: {
  metrics: SprintMetrics
  activeSprint: { startDate: Date | null; endDate: Date | null }
}) {
  const now = new Date()
  const start = activeSprint.startDate ?? now
  const end = activeSprint.endDate ?? now
  const totalDays = differenceInDays(end, start) || 1
  const elapsed = Math.min(totalDays, differenceInDays(now, start))
  const confidence = estimateDeliveryConfidence(
    metrics.completedPoints,
    metrics.plannedPoints,
    elapsed,
    totalDays
  )

  const pct = Math.round(confidence * 100)
  const color = pct >= 70 ? 'text-green-600' : pct >= 40 ? 'text-yellow-600' : 'text-red-600'

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle>Delivery Confidence</CardTitle>
          <TrendingUp size={16} className="text-green-500" />
        </div>
      </CardHeader>
      <CardContent>
        <div className={`text-4xl font-bold ${color}`}>{pct}%</div>
        <div className="text-xs text-gray-500 mb-3">On-track probability</div>
        <div className="w-full bg-gray-100 rounded-full h-2">
          <div
            className={`h-2 rounded-full transition-all ${pct >= 70 ? 'bg-green-500' : pct >= 40 ? 'bg-yellow-500' : 'bg-red-500'}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="mt-2 text-xs text-gray-500">
          {metrics.completedPoints} / {metrics.plannedPoints} pts · Day {elapsed}/{totalDays}
        </div>
      </CardContent>
    </Card>
  )
}

function BlockerCountWidget({ count, total }: { count: number; total: number }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle>Active Blockers</CardTitle>
          <Flame size={16} className="text-red-500" />
        </div>
      </CardHeader>
      <CardContent>
        <div className={`text-4xl font-bold ${count > 0 ? 'text-red-600' : 'text-green-600'}`}>
          {count}
        </div>
        <div className="text-xs text-gray-500 mb-2">
          {total > 0 ? `${Math.round((count / total) * 100)}% of issues` : 'No blockers'}
        </div>
        {count > 0 && (
          <Badge variant="danger" className="text-xs">Needs attention</Badge>
        )}
      </CardContent>
    </Card>
  )
}

function AgingTicketsWidget({ issues }: { issues: Array<{ created: Date; statusCategory: string }> }) {
  const aged14 = issues.filter(
    (i) => i.statusCategory !== 'Done' && differenceInDays(new Date(), i.created) > 14
  ).length
  const aged30 = issues.filter(
    (i) => i.statusCategory !== 'Done' && differenceInDays(new Date(), i.created) > 30
  ).length

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle>Aging Tickets</CardTitle>
          <Clock size={16} className="text-orange-500" />
        </div>
      </CardHeader>
      <CardContent>
        <div className={`text-4xl font-bold ${aged14 > 5 ? 'text-orange-600' : 'text-gray-800'}`}>
          {aged14}
        </div>
        <div className="text-xs text-gray-500 mb-3">open &gt;14 days</div>
        <div className="text-xs text-gray-600">
          <span className="text-red-600 font-semibold">{aged30}</span> open &gt;30 days
        </div>
      </CardContent>
    </Card>
  )
}

function VelocityWidget({ allMetrics }: { allMetrics: SprintMetrics[] }) {
  const data = allMetrics
    .filter((m) => m.sprint.state === 'closed')
    .slice(-6)
    .map((m) => ({
      name: m.sprint.name.replace(/^Sprint\s+/i, 'S'),
      planned: m.plannedPoints,
      completed: m.completedPoints,
    }))

  if (!data.length) return (
    <Card className="col-span-2">
      <CardHeader>
        <CardTitle>Team Velocity</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="h-40 flex items-center justify-center text-gray-400 text-sm">
          No closed sprint data yet
        </div>
      </CardContent>
    </Card>
  )

  return (
    <Card className="col-span-2">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle>Team Velocity (Last 6 Sprints)</CardTitle>
          <Zap size={16} className="text-blue-500" />
        </div>
      </CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={180}>
          <BarChart data={data} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray={CHART_GRID_PROPS.strokeDasharray} stroke="#f0f0f0" />
            <XAxis dataKey="name" tick={CHART_AXIS_TICK} />
            <YAxis tick={CHART_AXIS_TICK} />
            <Tooltip />
            <Bar dataKey="planned" fill="#e2e8f0" name="Planned" radius={[2, 2, 0, 0]} />
            <Bar dataKey="completed" fill="#3b82f6" name="Completed" radius={[2, 2, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  )
}

function EpicCompletionWidget({ metrics }: { metrics: ReturnType<typeof calcEpicMetrics>[] }) {
  const topEpics = metrics.slice(0, 5)
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle>Epic Progress</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {topEpics.length === 0 && (
          <p className="text-xs text-gray-400">No epic data loaded</p>
        )}
        {topEpics.map((em) => (
          <div key={em.epic.key}>
            <div className="flex justify-between text-xs mb-1">
              <span className="truncate max-w-32 text-gray-700">{em.epic.name}</span>
              <span className="font-medium">{Math.round(em.completionPercent)}%</span>
            </div>
            <div className="w-full bg-gray-100 rounded-full h-1.5">
              <div
                className="h-1.5 rounded-full bg-blue-500"
                style={{ width: `${em.completionPercent}%` }}
              />
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

function OverloadWidget({ overloaded, totalMembers }: { overloaded: number; totalMembers: number }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle>Team Load</CardTitle>
          <Users size={16} className="text-purple-500" />
        </div>
      </CardHeader>
      <CardContent>
        <div className={`text-4xl font-bold ${overloaded > 0 ? 'text-orange-600' : 'text-green-600'}`}>
          {overloaded}
        </div>
        <div className="text-xs text-gray-500 mb-2">overloaded members</div>
        <div className="text-xs text-gray-600">
          {totalMembers - overloaded} / {totalMembers} balanced
        </div>
      </CardContent>
    </Card>
  )
}

function ReleaseProgressWidget({ epicMetrics }: { epicMetrics: ReturnType<typeof calcEpicMetrics>[] }) {
  const done = epicMetrics.filter((e) => e.epic.done).length
  const total = epicMetrics.length
  const highRisk = epicMetrics.filter(
    (e) => e.deliveryRisk === 'High' || e.deliveryRisk === 'Critical'
  ).length
  const pct = total > 0 ? Math.round((done / total) * 100) : 0
  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle>Release Progress</CardTitle>
          <Target size={16} className="text-indigo-500" />
        </div>
      </CardHeader>
      <CardContent>
        <div className="text-4xl font-bold text-indigo-600">{pct}%</div>
        <div className="text-xs text-gray-500 mb-3">{done}/{total} epics complete</div>
        <div className="w-full bg-gray-100 rounded-full h-2 mb-2">
          <div className="h-2 rounded-full bg-indigo-500 transition-all" style={{ width: `${pct}%` }} />
        </div>
        {highRisk > 0 && (
          <div className="flex items-center gap-1 text-xs text-red-600">
            <AlertCircle size={12} />
            {highRisk} epic{highRisk !== 1 ? 's' : ''} at high risk
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function RiskHeatmapWidget({ teamMetrics }: { teamMetrics: TeamMemberMetrics[] }) {
  const top8 = teamMetrics.slice(0, 8)
  const riskColor = (util: number) => {
    if (util >= 0.9) return 'bg-red-500 text-white'
    if (util >= 0.7) return 'bg-orange-400 text-white'
    if (util >= 0.4) return 'bg-yellow-300 text-gray-800'
    return 'bg-green-200 text-gray-800'
  }
  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle>Risk Heatmap — Current Sprint</CardTitle>
          <AlertCircle size={16} className="text-orange-500" />
        </div>
        <p className="text-xs text-gray-500">Utilization per team member (green → red)</p>
      </CardHeader>
      <CardContent>
        {top8.length === 0 ? (
          <p className="text-xs text-gray-400 py-4 text-center">No team data</p>
        ) : (
          <div className="grid grid-cols-4 gap-2">
            {top8.map((m) => (
              <div
                key={m.user.accountId}
                className={`rounded-lg p-2.5 text-center text-xs font-medium ${riskColor(m.utilization)}`}
              >
                <div className="truncate font-semibold">{m.user.displayName.split(' ')[0]}</div>
                <div className="opacity-80">{Math.round(m.utilization * 100)}%</div>
                <div className="opacity-70">{m.assignedIssues} issues</div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

// ─── Main Dashboard ───────────────────────────────────────────────────────────

export function ExecutiveDashboard() {
  const { selectedBoardId, selectedProjectKey } = useSettingsStore()

  const { data: activeIssues = [], isLoading, sprints, activeSprint } = useBoardAllIssues(selectedBoardId)
  const { data: users = [] } = useProjectUsers(selectedProjectKey || null)

  const epics = useMemo(() => deriveEpicsFromIssues(activeIssues), [activeIssues])


  const allSprintMetrics = useMemo(() => {
    if (!sprints.length) return []
    return sprints
      .filter((s) => s.state !== 'future')
      .map((s) => calcSprintMetrics(s, activeIssues))
  }, [sprints, activeIssues])

  const activeMetrics = useMemo(() => {
    if (!activeSprint) return null
    return calcSprintMetrics(activeSprint, activeIssues)
  }, [activeSprint, activeIssues])

  const epicMetricsAll = useMemo(() => {
    if (!epics.length) return []
    return epics.map((e) => calcEpicMetrics(e, activeIssues.filter((i) => i.epicKey === e.key), allSprintMetrics))
  }, [epics, activeIssues, allSprintMetrics])

  const teamMetrics = useMemo(
    () => calcWorkloadDistribution(activeIssues, users),
    [activeIssues, users]
  )
  const overloaded = useMemo(() => findOverloadedMembers(teamMetrics), [teamMetrics])

  if (isLoading) {
    return (
      <div className="p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 8 }).map((_, i) => <CardSkeleton key={i} />)}
      </div>
    )
  }

  if (!selectedBoardId) {
    return (
      <div className="p-6 flex flex-col items-center justify-center min-h-96 text-center">
        <div className="w-16 h-16 rounded-full bg-blue-50 flex items-center justify-center mb-4">
          <Zap size={32} className="text-blue-500" />
        </div>
        <h2 className="text-xl font-semibold text-gray-800 mb-2">No Board Selected</h2>
        <p className="text-gray-500 text-sm max-w-xs">
          Go to Settings and connect your Jira account, then select a board to start seeing your dashboard.
        </p>
      </div>
    )
  }

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Executive Dashboard</h1>
        <p className="text-gray-500 text-sm mt-0.5">
          {activeSprint
            ? `Active: ${activeSprint.name}${activeSprint.endDate ? ` · Ends ${format(activeSprint.endDate, 'MMM d')}` : ''}`
            : 'No active sprint'}
        </p>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {activeMetrics ? (
          <>
            <SprintHealthWidget metrics={activeMetrics} />
            <DeliveryConfidenceWidget metrics={activeMetrics} activeSprint={activeSprint!} />
            <BlockerCountWidget count={activeMetrics.blockerCount} total={activeMetrics.issueCount} />
            <AgingTicketsWidget issues={activeIssues} />
          </>
        ) : (
          <div className="col-span-4 text-center py-8 text-gray-400">
            No sprint data available
          </div>
        )}
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <VelocityWidget allMetrics={allSprintMetrics} />
        <EpicCompletionWidget metrics={epicMetricsAll} />
      </div>

      {/* Second row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <OverloadWidget overloaded={overloaded.length} totalMembers={teamMetrics.length} />
        <ReleaseProgressWidget epicMetrics={epicMetricsAll} />

        {/* Avg Velocity */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>Avg Velocity</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-4xl font-bold text-blue-600">
              {Math.round(movingAverageVelocity(allSprintMetrics, 3))}
            </div>
            <div className="text-xs text-gray-500">pts / sprint (3-sprint avg)</div>
          </CardContent>
        </Card>

        {/* Issues summary */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>Sprint Issues</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-1 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-500">Total</span>
                <span className="font-medium">{activeIssues.length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-green-600">Done</span>
                <span className="font-medium">{activeIssues.filter((i: JiraIssue) => i.statusCategory === 'Done').length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-blue-500">In Progress</span>
                <span className="font-medium">{activeIssues.filter((i: JiraIssue) => i.statusCategory === 'In Progress').length}</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Risk Heatmap */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <RiskHeatmapWidget teamMetrics={teamMetrics} />
      </div>
    </div>
  )
}
