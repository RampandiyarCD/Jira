import { useMemo } from 'react'
import { useSettingsStore } from '@/store/settingsStore'
import { useBoard, useBoardAllIssues } from '@/hooks/useJira'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { CardSkeleton } from '@/components/ui/skeleton'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts'
import { CHART_AXIS_TICK, CHART_TOOLTIP_STYLE, CHART_GRID_PROPS } from '@/lib/constants'
import { Layers, CheckCircle2, Clock, Circle, AlertTriangle } from 'lucide-react'
import type { JiraIssue } from '@/models'
import { groupBy } from '@/lib/utils'
import { StatCard } from '@/components/StatCard'

const STATUS_CAT_COLOR: Record<string, string> = {
  'To Do': '#94a3b8',
  'In Progress': '#3b82f6',
  Done: '#22c55e',
}

const PRIORITY_COLOR: Record<string, string> = {
  Highest: '#ef4444',
  High: '#f97316',
  Medium: '#eab308',
  Low: '#22c55e',
  Lowest: '#94a3b8',
}

// ─── status breakdown table ─────────────────────────────────────────────────

function StatusTable({ issues }: { issues: JiraIssue[] }) {
  const byStatus = groupBy(issues, (i) => i.status)
  const rows = Object.entries(byStatus)
    .map(([status, items]) => ({
      status,
      count: items.length,
      category: items[0]?.statusCategory ?? 'To Do',
      pct: Math.round((items.length / issues.length) * 100),
    }))
    .sort((a, b) => b.count - a.count)

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Issues by Status</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-gray-500 uppercase tracking-wide">
              <th className="px-4 py-2">Status</th>
              <th className="px-4 py-2">Category</th>
              <th className="px-4 py-2 text-right">Count</th>
              <th className="px-4 py-2 text-right">%</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.status} className="border-b last:border-0 hover:bg-gray-50">
                <td className="px-4 py-2 font-medium text-gray-800">{r.status}</td>
                <td className="px-4 py-2">
                  <span
                    className="inline-block px-2 py-0.5 rounded-full text-white text-xs font-medium"
                    style={{ backgroundColor: STATUS_CAT_COLOR[r.category] ?? '#94a3b8' }}
                  >
                    {r.category}
                  </span>
                </td>
                <td className="px-4 py-2 text-right font-bold text-gray-900">{r.count}</td>
                <td className="px-4 py-2 text-right text-gray-500">{r.pct}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  )
}

// ─── main page ──────────────────────────────────────────────────────────────

export function BoardOverviewPage() {
  const { selectedBoardId } = useSettingsStore()
  const { data: board, isLoading: loadingBoard } = useBoard(selectedBoardId)
  const { data: issues = [], isLoading: loadingIssues } = useBoardAllIssues(selectedBoardId)

  const isLoading = loadingBoard || loadingIssues

  const stats = useMemo(() => {
    const total = issues.length
    const todo = issues.filter((i) => i.statusCategory === 'To Do').length
    const inProgress = issues.filter((i) => i.statusCategory === 'In Progress').length
    const done = issues.filter((i) => i.statusCategory === 'Done').length
    return { total, todo, inProgress, done }
  }, [issues])

  const statusChartData = useMemo(() => {
    const byStatus = groupBy(issues, (i) => i.status)
    return Object.entries(byStatus)
      .map(([name, items]) => ({
        name,
        count: items.length,
        category: items[0]?.statusCategory ?? 'To Do',
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12)
  }, [issues])

  const issueTypeData = useMemo(() => {
    const byType = groupBy(issues, (i) => i.issueType || 'Unknown')
    return Object.entries(byType)
      .map(([name, items]) => ({ name, count: items.length }))
      .sort((a, b) => b.count - a.count)
  }, [issues])

  const priorityData = useMemo(() => {
    const byPriority = groupBy(issues, (i) => i.priority || 'Unknown')
    return Object.entries(byPriority)
      .map(([name, items]) => ({ name, count: items.length }))
      .sort((a, b) => b.count - a.count)
  }, [issues])

  if (!selectedBoardId) {
    return (
      <div className="p-6 text-center text-gray-400 mt-20">
        <Layers size={40} className="mx-auto mb-3 opacity-40" />
        <p className="text-lg font-medium">No board selected</p>
        <p className="text-sm mt-1">Go to Settings and select a board to view its overview.</p>
      </div>
    )
  }

  if (isLoading) {
    return (
      <div className="p-6 space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      </div>
    )
  }

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-gray-900">
              {board?.name ?? `Board ${selectedBoardId}`}
            </h1>
            {board?.type && (
              <Badge
                variant="secondary"
                className={
                  board.type === 'scrum'
                    ? 'bg-blue-100 text-blue-700'
                    : board.type === 'kanban'
                      ? 'bg-purple-100 text-purple-700'
                      : 'bg-gray-100 text-gray-700'
                }
              >
                {board.type.charAt(0).toUpperCase() + board.type.slice(1)}
              </Badge>
            )}
          </div>
          <p className="text-gray-500 text-sm mt-1">
            Board ID: {selectedBoardId}
            {board?.projectKey ? ` · ${board.projectKey}` : ''}
          </p>
        </div>
        <div className="text-right text-xs text-gray-400 bg-gray-50 rounded-lg px-3 py-2">
          <p className="font-medium text-gray-600 text-sm">{stats.total} total issues</p>
          <p>{issues.filter((i) => i.statusCategory !== 'Done').length} open</p>
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Issues"
          value={stats.total}
          subtitle="all statuses"
          icon={Layers}
          iconColor="text-gray-700"
        />
        <StatCard
          title="To Do"
          value={stats.todo}
          subtitle={`${stats.total ? Math.round((stats.todo / stats.total) * 100) : 0}% of total`}
          icon={Circle}
          iconColor="text-slate-500"
        />
        <StatCard
          title="In Progress"
          value={stats.inProgress}
          subtitle={`${stats.total ? Math.round((stats.inProgress / stats.total) * 100) : 0}% of total`}
          icon={Clock}
          iconColor="text-blue-600"
        />
        <StatCard
          title="Done"
          value={stats.done}
          subtitle={`${stats.total ? Math.round((stats.done / stats.total) * 100) : 0}% of total`}
          icon={CheckCircle2}
          iconColor="text-green-600"
        />
      </div>

      {/* Status chart + table */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Bar chart */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Cards per Status</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={statusChartData} layout="vertical" margin={{ left: 8, right: 16 }}>
                <CartesianGrid strokeDasharray={CHART_GRID_PROPS.strokeDasharray} horizontal={false} />
                <XAxis type="number" tick={CHART_AXIS_TICK} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={110}
                  tick={CHART_AXIS_TICK}
                  tickFormatter={(v: string) => (v.length > 18 ? v.slice(0, 16) + '…' : v)}
                />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                  {statusChartData.map((entry, idx) => (
                    <Cell
                      key={idx}
                      fill={STATUS_CAT_COLOR[entry.category] ?? '#94a3b8'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Status table */}
        <StatusTable issues={issues} />
      </div>

      {/* Issue type + Priority breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Issue type */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">By Issue Type</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {issueTypeData.map(({ name, count }) => (
                <div key={name} className="flex items-center gap-3">
                  <span className="text-sm text-gray-700 w-32 truncate" title={name}>
                    {name}
                  </span>
                  <div className="flex-1 bg-gray-100 rounded-full h-2 overflow-hidden">
                    <div
                      className="h-full bg-blue-400 rounded-full"
                      style={{
                        width: `${stats.total ? Math.round((count / stats.total) * 100) : 0}%`,
                      }}
                    />
                  </div>
                  <span className="text-sm font-semibold text-gray-900 w-8 text-right">
                    {count}
                  </span>
                </div>
              ))}
              {issueTypeData.length === 0 && (
                <p className="text-sm text-gray-400 text-center py-4">No data</p>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Priority */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <AlertTriangle size={15} className="text-orange-400" />
              By Priority
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {priorityData.map(({ name, count }) => (
                <div key={name} className="flex items-center gap-3">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: PRIORITY_COLOR[name] ?? '#94a3b8' }}
                  />
                  <span className="text-sm text-gray-700 w-28 truncate" title={name}>
                    {name}
                  </span>
                  <div className="flex-1 bg-gray-100 rounded-full h-2 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${stats.total ? Math.round((count / stats.total) * 100) : 0}%`,
                        backgroundColor: PRIORITY_COLOR[name] ?? '#94a3b8',
                      }}
                    />
                  </div>
                  <span className="text-sm font-semibold text-gray-900 w-8 text-right">
                    {count}
                  </span>
                </div>
              ))}
              {priorityData.length === 0 && (
                <p className="text-sm text-gray-400 text-center py-4">No data</p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
