import { useMemo, useState } from 'react'
import { useSettingsStore } from '@/store/settingsStore'
import { useBoardAllIssues } from '@/hooks/useJira'
import { calcSprintMetrics } from '@/analytics/sprintAnalytics'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { CardSkeleton } from '@/components/ui/skeleton'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
  RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar,
} from 'recharts'
import { CHART_AXIS_TICK, CHART_TOOLTIP_STYLE, CHART_GRID_PROPS } from '@/lib/constants'
import type { Sprint, SprintMetrics } from '@/models'

function SprintSelector({
  sprints,
  selected,
  onChange,
  label,
}: {
  sprints: Sprint[]
  selected: number | null
  onChange: (id: number | null) => void
  label: string
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-gray-500 font-medium">{label}</span>
      <select
        className="text-sm border rounded px-2 py-1 bg-white"
        value={selected ?? ''}
        onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
      >
        <option value="">Select sprint</option>
        {sprints.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name} ({s.state})
          </option>
        ))}
      </select>
    </div>
  )
}

export function SprintComparisonPage() {
  const { selectedBoardId } = useSettingsStore()
  const { data: allIssues = [], isLoading: loadingSprints, sprints } = useBoardAllIssues(selectedBoardId)

  const closedSprints = sprints.filter((s) => s.state === 'closed' || s.state === 'active')

  const [sprint1Id, setSprint1Id] = useState<number | null>(null)
  const [sprint2Id, setSprint2Id] = useState<number | null>(null)

  const issues1 = useMemo(
    () => sprint1Id ? allIssues.filter((i) => i.sprintIds.includes(sprint1Id)) : [],
    [allIssues, sprint1Id]
  )
  const issues2 = useMemo(
    () => sprint2Id ? allIssues.filter((i) => i.sprintIds.includes(sprint2Id)) : [],
    [allIssues, sprint2Id]
  )

  const sprint1 = closedSprints.find((s) => s.id === sprint1Id) ?? null
  const sprint2 = closedSprints.find((s) => s.id === sprint2Id) ?? null

  const metrics1 = useMemo(
    () => (sprint1 && issues1.length ? calcSprintMetrics(sprint1, issues1) : null),
    [sprint1, issues1]
  )
  const metrics2 = useMemo(
    () => (sprint2 && issues2.length ? calcSprintMetrics(sprint2, issues2) : null),
    [sprint2, issues2]
  )

  if (!selectedBoardId) {
    return (
      <div className="p-6 text-center text-gray-400 mt-20">
        <p>Select a board in Settings to compare sprints.</p>
      </div>
    )
  }

  if (loadingSprints) {
    return (
      <div className="p-6 grid grid-cols-1 lg:grid-cols-2 gap-4">
        {Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />)}
      </div>
    )
  }

  const comparisonData = metrics1 && metrics2
    ? [
        { metric: 'Completion %', sprint1: Math.round(metrics1.completionRate * 100), sprint2: Math.round(metrics2.completionRate * 100) },
        { metric: 'Velocity (pts)', sprint1: metrics1.completedPoints, sprint2: metrics2.completedPoints },
        { metric: 'Spillover %', sprint1: Math.round(metrics1.spilloverRate * 100), sprint2: Math.round(metrics2.spilloverRate * 100) },
        { metric: 'Scope Creep %', sprint1: Math.round(metrics1.scopeCreepPercent * 100), sprint2: Math.round(metrics2.scopeCreepPercent * 100) },
        { metric: 'Blockers', sprint1: metrics1.blockerCount, sprint2: metrics2.blockerCount },
        { metric: 'Avg Cycle Time (h)', sprint1: Math.round(metrics1.avgCycleTimeHours ?? 0), sprint2: Math.round(metrics2.avgCycleTimeHours ?? 0) },
      ]
    : []

  const radarData = metrics1 && metrics2
    ? [
        { subject: 'Completion', A: metrics1.completionRate * 100, B: metrics2.completionRate * 100, fullMark: 100 },
        { subject: 'Velocity', A: Math.min(100, (metrics1.completedPoints / Math.max(metrics1.plannedPoints, 1)) * 100), B: Math.min(100, (metrics2.completedPoints / Math.max(metrics2.plannedPoints, 1)) * 100), fullMark: 100 },
        { subject: 'Low Spillover', A: (1 - metrics1.spilloverRate) * 100, B: (1 - metrics2.spilloverRate) * 100, fullMark: 100 },
        { subject: 'Low Scope Creep', A: (1 - metrics1.scopeCreepPercent) * 100, B: (1 - metrics2.scopeCreepPercent) * 100, fullMark: 100 },
        { subject: 'Flow Speed', A: Math.max(0, 100 - (metrics1.avgCycleTimeHours ?? 0) / 2), B: Math.max(0, 100 - (metrics2.avgCycleTimeHours ?? 0) / 2), fullMark: 100 },
      ]
    : []

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Sprint Comparison</h1>
        <p className="text-gray-500 text-sm">Compare two sprints side by side</p>
      </div>

      <div className="flex gap-6 flex-wrap">
        <SprintSelector sprints={closedSprints} selected={sprint1Id} onChange={setSprint1Id} label="Sprint A:" />
        <SprintSelector sprints={closedSprints} selected={sprint2Id} onChange={setSprint2Id} label="Sprint B:" />
      </div>

      {!metrics1 || !metrics2 ? (
        <div className="text-center text-gray-400 mt-10">
          <p>Select two sprints above to see comparison</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Bar comparison */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Metric Comparison</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={comparisonData} layout="vertical" margin={{ left: 8 }}>
                  <CartesianGrid strokeDasharray={CHART_GRID_PROPS.strokeDasharray} horizontal={false} />
                  <XAxis type="number" tick={CHART_AXIS_TICK} />
                  <YAxis type="category" dataKey="metric" width={120} tick={CHART_AXIS_TICK} />
                  <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                  <Legend />
                  <Bar dataKey="sprint1" name={sprint1?.name ?? 'Sprint A'} fill="#3b82f6" radius={[0, 4, 4, 0]} />
                  <Bar dataKey="sprint2" name={sprint2?.name ?? 'Sprint B'} fill="#8b5cf6" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Radar comparison */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Performance Radar</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <RadarChart data={radarData}>
                  <PolarGrid />
                  <PolarAngleAxis dataKey="subject" tick={CHART_AXIS_TICK} />
                  <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fontSize: 10 }} />
                  <Radar name={sprint1?.name ?? 'A'} dataKey="A" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.3} />
                  <Radar name={sprint2?.name ?? 'B'} dataKey="B" stroke="#8b5cf6" fill="#8b5cf6" fillOpacity={0.3} />
                  <Legend />
                  <Tooltip />
                </RadarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Summary cards */}
          <MetricSummaryCard label="Sprint A" metrics={metrics1} />
          <MetricSummaryCard label="Sprint B" metrics={metrics2} />
        </div>
      )}
    </div>
  )
}

function MetricSummaryCard({ label, metrics }: { label: string; metrics: SprintMetrics }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{label}: {metrics.sprint.name}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <p className="text-gray-500">Planned</p>
            <p className="font-bold">{metrics.plannedPoints} pts / {metrics.issueCount} issues</p>
          </div>
          <div>
            <p className="text-gray-500">Completed</p>
            <p className="font-bold text-green-600">{metrics.completedPoints} pts / {metrics.completedCount} issues</p>
          </div>
          <div>
            <p className="text-gray-500">Spillover</p>
            <p className="font-bold text-orange-600">{metrics.spilloverPoints} pts ({Math.round(metrics.spilloverRate * 100)}%)</p>
          </div>
          <div>
            <p className="text-gray-500">Scope Added</p>
            <p className="font-bold text-purple-600">{metrics.addedPoints} pts ({Math.round(metrics.scopeCreepPercent * 100)}%)</p>
          </div>
          <div>
            <p className="text-gray-500">Blockers</p>
            <p className="font-bold text-red-600">{metrics.blockerCount}</p>
          </div>
          <div>
            <p className="text-gray-500">Avg Cycle Time</p>
            <p className="font-bold">{Math.round(metrics.avgCycleTimeHours ?? 0)}h</p>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
