import { useMemo } from 'react'
import { AgGridReact } from 'ag-grid-react'
import type { ColDef, ICellRendererParams } from 'ag-grid-community'
import { useSettingsStore } from '@/store/settingsStore'
import { useBoardAllIssues, useProjectUsers } from '@/hooks/useJira'
import {
  calcWorkloadDistribution,
  calcWorkloadImbalanceScore,
  findOverloadedMembers,
} from '@/analytics/teamAnalytics'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { CardSkeleton } from '@/components/ui/skeleton'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from 'recharts'
import { CHART_AXIS_TICK, CHART_GRID_PROPS } from '@/lib/constants'

export function TeamPage() {
  const { selectedBoardId, selectedProjectKey } = useSettingsStore()
  const { data: issues = [], isLoading: loadingIssues } = useBoardAllIssues(selectedBoardId)
  const { data: users = [], isLoading: loadingUsers } = useProjectUsers(selectedProjectKey || null)

  const teamMetrics = useMemo(() => calcWorkloadDistribution(issues, users), [issues, users])
  const overloaded = useMemo(() => findOverloadedMembers(teamMetrics), [teamMetrics])
  const imbalance = useMemo(() => calcWorkloadImbalanceScore(teamMetrics), [teamMetrics])
  const workloadData = teamMetrics.slice(0, 10).map((m) => ({
    name: m.user.displayName.split(' ')[0],
    assigned: m.assignedIssues,
    completed: m.completedIssues,
    inProgress: m.inProgressIssues,
    points: m.totalPoints,
  }))

  const MemberCellRenderer = (p: ICellRendererParams) => {
    const name = p.value as string
    return (
      <div className="flex items-center gap-2">
        <div className="w-6 h-6 rounded-full bg-blue-100 flex items-center justify-center text-xs font-bold text-blue-700">
          {name.charAt(0)}
        </div>
        <span>{name}</span>
      </div>
    )
  }

  const UtilizationCellRenderer = (p: ICellRendererParams) => {
    const pct = Math.round((p.value ?? 0) * 100)
    const color = pct >= 90 ? 'bg-red-500' : pct >= 70 ? 'bg-orange-400' : 'bg-blue-500'
    return (
      <div className="flex items-center gap-1">
        <div className="w-16 bg-gray-100 rounded-full h-1.5">
          <div className={`h-1.5 rounded-full ${color}`} style={{ width: `${pct}%` }} />
        </div>
        <span className="text-xs">{pct}%</span>
      </div>
    )
  }

  const teamColDefs = useMemo<ColDef[]>(() => [
    {
      field: 'user.displayName',
      headerName: 'Member',
      flex: 1,
      minWidth: 140,
      cellRenderer: MemberCellRenderer,
    },
    { field: 'assignedIssues', headerName: 'Assigned', width: 110, type: 'numericColumn' },
    { field: 'completedIssues', headerName: 'Done', width: 90, type: 'numericColumn' },
    { field: 'inProgressIssues', headerName: 'In Progress', width: 120, type: 'numericColumn' },
    { field: 'totalPoints', headerName: 'Points', width: 90, type: 'numericColumn' },
    {
      field: 'utilization',
      headerName: 'Utilization',
      width: 130,
      cellRenderer: UtilizationCellRenderer,
    },
    {
      field: 'avgCycleTimeHours',
      headerName: 'Avg Cycle',
      width: 120,
      valueFormatter: (p) => p.value != null ? `${Math.round(p.value as number)}h` : '\u2013',
    },
    {
      field: 'throughput',
      headerName: 'Throughput',
      width: 120,
      type: 'numericColumn',
    },
    {
      field: 'contextSwitchingScore',
      headerName: 'Context Switch',
      width: 140,
      valueFormatter: (p) => p.value != null ? `${(p.value as number).toFixed(1)}/10` : '\u2013',
    },
  ], [])

  if (!selectedBoardId) {
    return (
      <div className="p-6 text-center text-gray-400 mt-20">
        <p>Select a board in Settings to view team analytics.</p>
      </div>
    )
  }

  const isLoading = loadingIssues || loadingUsers

  if (isLoading) {
    return (
      <div className="p-6 grid grid-cols-1 lg:grid-cols-2 gap-4">
        {Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />)}
      </div>
    )
  }

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Team Analytics</h1>
        <p className="text-gray-500 text-sm">Workload, utilization, and throughput per engineer</p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-4">
            <div className="text-2xl font-bold text-gray-800">{users.length}</div>
            <div className="text-xs text-gray-500">Team Members</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className={`text-2xl font-bold ${overloaded.length > 0 ? 'text-orange-600' : 'text-green-600'}`}>
              {overloaded.length}
            </div>
            <div className="text-xs text-gray-500">Overloaded</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className={`text-2xl font-bold ${imbalance > 0.5 ? 'text-red-600' : imbalance > 0.25 ? 'text-yellow-600' : 'text-green-600'}`}>
              {Math.round(imbalance * 100)}%
            </div>
            <div className="text-xs text-gray-500">Workload Imbalance</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className="text-2xl font-bold text-blue-600">
              {teamMetrics.length > 0
                ? Math.round(teamMetrics.reduce((acc, m) => acc + m.throughput, 0) / teamMetrics.length)
                : 0}
            </div>
            <div className="text-xs text-gray-500">Avg Throughput</div>
          </CardContent>
        </Card>
      </div>

      {/* Workload Chart */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle>Workload Distribution</CardTitle>
          <CardDescription>Issues assigned, in progress, and completed per engineer</CardDescription>
        </CardHeader>
        <CardContent>
          {workloadData.length > 0 ? (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={workloadData} margin={{ left: -20, right: 4, top: 4, bottom: 20 }}>
                <CartesianGrid strokeDasharray={CHART_GRID_PROPS.strokeDasharray} stroke="#f0f0f0" />
                <XAxis dataKey="name" tick={CHART_AXIS_TICK} angle={-30} textAnchor="end" />
                <YAxis tick={CHART_AXIS_TICK} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="assigned" fill="#e2e8f0" name="Assigned" radius={[2, 2, 0, 0]} />
                <Bar dataKey="inProgress" fill="#f59e0b" name="In Progress" radius={[2, 2, 0, 0]} />
                <Bar dataKey="completed" fill="#10b981" name="Completed" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-52 flex items-center justify-center text-gray-400 text-sm">
              No workload data available
            </div>
          )}
        </CardContent>
      </Card>

      {/* Team AG Grid */}
      <Card>
        <CardHeader>
          <CardTitle>Member Details</CardTitle>
        </CardHeader>
        <CardContent>
          {teamMetrics.length === 0 ? (
            <p className="text-center text-gray-400 text-sm py-8">No team data for this sprint</p>
          ) : (
            <div
              className="ag-theme-quartz"
              style={{ height: Math.min(teamMetrics.length * 42 + 48, 480) }}
            >
              <AgGridReact
                rowData={teamMetrics}
                columnDefs={teamColDefs}
                domLayout="normal"
                suppressMovableColumns
                defaultColDef={{ sortable: true, resizable: true, filter: true }}
              />
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
