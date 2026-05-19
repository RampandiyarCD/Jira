import { useState, useMemo } from 'react'
import { AgGridReact } from 'ag-grid-react'
import type { ColDef } from 'ag-grid-community'
import { useSettingsStore } from '@/store/settingsStore'
import { useBoardAllIssues } from '@/hooks/useJira'
import {
  calcSprintMetrics,
  getScopeCreepIssues,
  calcSprintHealthScore,
} from '@/analytics/sprintAnalytics'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Select, Label } from '@/components/ui/form'
import { ChartSkeleton } from '@/components/ui/skeleton'

import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
  PieChart, Pie, Cell,
} from 'recharts'
import { CHART_AXIS_TICK, CHART_GRID_PROPS } from '@/lib/constants'
import { healthScoreColor } from '@/lib/utils'

const COLORS = ['#3b82f6', '#f59e0b', '#ef4444', '#10b981', '#8b5cf6']

export function SprintAnalyticsPage() {
  const { selectedBoardId } = useSettingsStore()
  const { data: allIssues = [], isLoading: loadingIssues, sprints } = useBoardAllIssues(selectedBoardId)
  const loadingSprints = loadingIssues
  const [selectedSprintId, setSelectedSprintId] = useState<number | null>(null)

  const activeSprint = sprints.find((s) => s.state === 'active')
  const effectiveSprintId = selectedSprintId ?? activeSprint?.id ?? sprints[0]?.id ?? null

  const issues = useMemo(
    () => effectiveSprintId ? allIssues.filter((i) => i.sprintIds.includes(effectiveSprintId)) : [],
    [allIssues, effectiveSprintId]
  )

  const selectedSprint = sprints.find((s) => s.id === effectiveSprintId) ?? null

  const sprintMetrics = useMemo(() => {
    if (!selectedSprint) return null
    return calcSprintMetrics(selectedSprint, issues)
  }, [selectedSprint, issues])

  // Only compute trend for closed sprints (they all share the same issues source — in a real app you'd
  // fetch each sprint's issues separately; here we show the current sprint's data as the only data point)
  const velocityData = useMemo(() => {
    if (!selectedSprint || !sprintMetrics) return []
    return [{
      name: selectedSprint.name.replace(/Sprint\s+/i, 'S'),
      planned: sprintMetrics.plannedPoints,
      completed: sprintMetrics.completedPoints,
      velocity: sprintMetrics.completedPoints,
    }]
  }, [selectedSprint, sprintMetrics])

  const scopeCreepIssues = useMemo(() => {
    if (!selectedSprint) return []
    return getScopeCreepIssues(issues, selectedSprint)
  }, [issues, selectedSprint])

  const scopeCreepColDefs = useMemo<ColDef[]>(() => [
    { field: 'key', headerName: 'Key', width: 120, cellRenderer: (p: { value: string }) =>
      `<span class="font-mono text-xs text-blue-600">${p.value}</span>` },
    { field: 'summary', headerName: 'Summary', flex: 1, minWidth: 200 },
    { field: 'status', headerName: 'Status', width: 140 },
    { field: 'assignee.displayName', headerName: 'Assignee', width: 150,
      valueGetter: (p: { data: { assignee?: { displayName: string } } }) => p.data.assignee?.displayName ?? 'Unassigned' },
    { field: 'storyPoints', headerName: 'Points', width: 90, type: 'numericColumn' },
  ], [])

  const pieData = useMemo(() => {
    if (!sprintMetrics) return []
    return [
      { name: 'Completed', value: sprintMetrics.completedPoints },
      { name: 'Spillover', value: sprintMetrics.spilloverPoints },
      { name: 'Added', value: sprintMetrics.addedPoints },
    ].filter((d) => d.value > 0)
  }, [sprintMetrics])

  const healthScore = sprintMetrics ? calcSprintHealthScore(sprintMetrics) : 0

  if (!selectedBoardId) {
    return (
      <div className="p-6 text-center text-gray-400 mt-20">
        <p>Select a board in Settings to view sprint analytics.</p>
      </div>
    )
  }

  if (!loadingSprints && sprints.length === 0) {
    return (
      <div className="p-6 text-center text-gray-400 mt-20">
        <p className="text-lg font-medium">No sprints found for this board.</p>
        <p className="text-sm mt-1">This may be a Kanban board. Switch to a Scrum board in Settings to see sprint data.</p>
      </div>
    )
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Sprint Analytics</h1>
          <p className="text-gray-500 text-sm">Commitment, velocity, and scope analysis</p>
        </div>
        <div className="flex items-center gap-2">
          <Label htmlFor="sprintSelect" className="sr-only">Sprint</Label>
          <Select
            id="sprintSelect"
            className="w-56"
            value={effectiveSprintId ?? ''}
            onChange={(e) => setSelectedSprintId(Number(e.target.value))}
          >
            {sprints.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} {s.state === 'active' ? '(Active)' : s.state === 'closed' ? '(Closed)' : ''}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {loadingIssues || loadingSprints ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <ChartSkeleton />
          <ChartSkeleton />
        </div>
      ) : (
        <>
          {/* KPI Row */}
          {sprintMetrics && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <Card>
                <CardContent className="pt-4">
                  <div className="text-2xl font-bold text-blue-600">
                    {Math.round(sprintMetrics.completionRate * 100)}%
                  </div>
                  <div className="text-xs text-gray-500">Completion Rate</div>
                  <div className="text-xs text-gray-400 mt-1">
                    {sprintMetrics.completedPoints}/{sprintMetrics.plannedPoints} pts
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-4">
                  <div className="text-2xl font-bold text-orange-600">
                    {Math.round(sprintMetrics.spilloverRate * 100)}%
                  </div>
                  <div className="text-xs text-gray-500">Carry Forward Rate</div>
                  <div className="text-xs text-gray-400 mt-1">
                    {sprintMetrics.spilloverPoints} pts
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-4">
                  <div className="text-2xl font-bold text-yellow-600">
                    {Math.round(sprintMetrics.scopeCreepPercent * 100)}%
                  </div>
                  <div className="text-xs text-gray-500">Scope Change</div>
                  <div className="text-xs text-gray-400 mt-1">
                    {sprintMetrics.addedPoints} pts added
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-4">
                  <div className={`text-2xl font-bold ${healthScoreColor(healthScore)}`}>
                    {healthScore}
                  </div>
                  <div className="text-xs text-gray-500">Health Score</div>
                  <div className="text-xs text-gray-400 mt-1">/100</div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Planned vs Delivered */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle>Planned vs Delivered</CardTitle>
                <CardDescription>Story points committed vs completed</CardDescription>
              </CardHeader>
              <CardContent>
                {velocityData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={velocityData} margin={{ left: -20, right: 4, top: 4, bottom: 0 }}>
                      <CartesianGrid strokeDasharray={CHART_GRID_PROPS.strokeDasharray} stroke="#f0f0f0" />
                      <XAxis dataKey="name" tick={CHART_AXIS_TICK} />
                      <YAxis tick={CHART_AXIS_TICK} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="planned" fill="#e2e8f0" name="Planned" radius={[3, 3, 0, 0]} />
                      <Bar dataKey="completed" fill="#3b82f6" name="Completed" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-52 flex items-center justify-center text-gray-400 text-sm">
                    No data
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Scope Breakdown Pie */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle>Sprint Scope Breakdown</CardTitle>
                <CardDescription>Distribution of story points</CardDescription>
              </CardHeader>
              <CardContent>
                {pieData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={220}>
                    <PieChart>
                      <Pie
                        data={pieData}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={90}
                        paddingAngle={3}
                        dataKey="value"
                        label={({ name, value }) => `${name}: ${value}`}
                        labelLine={false}
                      >
                        {pieData.map((_, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-52 flex items-center justify-center text-gray-400 text-sm">
                    No data
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Scope Creep AG Grid Table */}
          {scopeCreepIssues.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Scope Additions After Sprint Start</CardTitle>
                <CardDescription>
                  {scopeCreepIssues.length} issue{scopeCreepIssues.length !== 1 ? 's' : ''} added after sprint began
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div
                  className="ag-theme-quartz"
                  style={{ height: Math.min(scopeCreepIssues.length * 42 + 48, 360) }}
                >
                  <AgGridReact
                    rowData={scopeCreepIssues}
                    columnDefs={scopeCreepColDefs}
                    domLayout="normal"
                    suppressMovableColumns
                    defaultColDef={{ sortable: true, resizable: true, filter: true }}
                  />
                </div>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  )
}
