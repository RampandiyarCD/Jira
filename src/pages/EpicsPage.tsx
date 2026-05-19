import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { AgGridReact } from 'ag-grid-react'
import type { ColDef, ICellRendererParams } from 'ag-grid-community'
import { useSettingsStore } from '@/store/settingsStore'
import { useBoardAllIssues } from '@/hooks/useJira'
import { calcEpicMetrics } from '@/analytics/epicAnalytics'
import { calcSprintMetrics } from '@/analytics/sprintAnalytics'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { format } from 'date-fns'
import { deriveEpicsFromIssues, healthScoreColor } from '@/lib/utils'
import { RiskBadge } from '@/components/StatusBadge'
import type { EpicMetrics } from '@/models'

export function EpicsPage() {
  const { selectedBoardId } = useSettingsStore()
  const { data: issues = [], isLoading: loadingIssues, sprints } = useBoardAllIssues(selectedBoardId)
  const navigate = useNavigate()

  // Derive epics from issues — no separate API call needed
  const epics = useMemo(() => deriveEpicsFromIssues(issues), [issues])

  const sprintMetricsList = useMemo(() =>
    sprints.filter((s) => s.state !== 'future').map((s) => calcSprintMetrics(s, issues)),
    [sprints, issues]
  )

  const epicMetrics = useMemo(() =>
    epics.map((e) =>
      calcEpicMetrics(
        e,
        issues.filter((i) => i.epicKey === e.key),
        sprintMetricsList
      )
    ).sort((a, b) => {
      const riskOrder = { Critical: 0, High: 1, Medium: 2, Low: 3 }
      return riskOrder[a.deliveryRisk] - riskOrder[b.deliveryRisk]
    }),
    [epics, issues, sprintMetricsList]
  )

  const highRisk = epicMetrics.filter((e) => e.deliveryRisk === 'High' || e.deliveryRisk === 'Critical')
  const avgHealth = epicMetrics.length
    ? Math.round(epicMetrics.reduce((acc, e) => acc + e.healthScore, 0) / epicMetrics.length)
    : 0

  const epicColDefs = useMemo<ColDef<EpicMetrics>[]>(() => [
    { field: 'epic.key', headerName: 'Key', width: 120 },
    { field: 'epic.name', headerName: 'Name', flex: 2, minWidth: 180 },
    {
      headerName: 'Progress',
      field: 'completionPercent',
      width: 140,
      cellRenderer: (p: ICellRendererParams<EpicMetrics>) => {
        const pct = Math.round(p.value ?? 0)
        return (
          <div className="flex items-center gap-2">
            <div className="w-20 bg-gray-100 rounded-full h-1.5">
              <div className="h-1.5 rounded-full bg-blue-500" style={{ width: `${pct}%` }} />
            </div>
            <span className="text-xs">{pct}%</span>
          </div>
        )
      },
    },
    {
      field: 'healthScore',
      headerName: 'Health',
      width: 100,
      type: 'numericColumn',
      cellRenderer: (p: ICellRendererParams<EpicMetrics>) => {
        const v = p.value ?? 0
        return <span className={`font-semibold ${healthScoreColor(v)}`}>{v}</span>
      },
    },
    {
      field: 'deliveryRisk',
      headerName: 'Risk',
      width: 110,
      cellRenderer: (p: ICellRendererParams<EpicMetrics>) => {
        return <RiskBadge risk={p.value as 'Low' | 'Medium' | 'High' | 'Critical'} />
      },
    },
    {
      field: 'completionConfidence',
      headerName: 'Confidence',
      width: 120,
      type: 'numericColumn',
      valueFormatter: (p) => p.value != null ? `${Math.round(p.value)}%` : '–',
    },
    {
      field: 'estimatedCompletionDate',
      headerName: 'Est. Completion',
      width: 150,
      valueFormatter: (p) => p.value ? format(p.value as Date, 'MMM d, yyyy') : '–',
    },
    { field: 'blockerCount', headerName: 'Blockers', width: 100, type: 'numericColumn' },
    { field: 'totalIssues', headerName: 'Issues', width: 90, type: 'numericColumn' },
  ], [])

  if (!selectedBoardId) {
    return (
      <div className="p-6 text-center text-gray-400 mt-20">
        <p>Select a board in Settings to view epic intelligence.</p>
      </div>
    )
  }

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Epic Intelligence</h1>
        <p className="text-gray-500 text-sm">Portfolio health, risk scoring, and delivery prediction</p>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-4">
            <div className="text-2xl font-bold text-gray-800">{epics.length}</div>
            <div className="text-xs text-gray-500">Total Epics</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className="text-2xl font-bold text-green-600">
              {epicMetrics.filter((e) => e.epic.done).length}
            </div>
            <div className="text-xs text-gray-500">Completed</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className={`text-2xl font-bold ${highRisk.length > 0 ? 'text-red-600' : 'text-green-600'}`}>
              {highRisk.length}
            </div>
            <div className="text-xs text-gray-500">High/Critical Risk</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className={`text-2xl font-bold ${avgHealth >= 70 ? 'text-green-600' : avgHealth >= 40 ? 'text-yellow-600' : 'text-red-600'}`}>
              {avgHealth}
            </div>
            <div className="text-xs text-gray-500">Avg Health Score</div>
          </CardContent>
        </Card>
      </div>

      {/* Epic AG Grid */}
      <Card>
        <CardHeader>
          <CardTitle>All Epics</CardTitle>
          <CardDescription>Sortable / filterable. Sorted by delivery risk.</CardDescription>
        </CardHeader>
        <CardContent>
          {loadingIssues ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-12 bg-gray-100 rounded animate-pulse" />
              ))}
            </div>
          ) : epicMetrics.length === 0 ? (
            <p className="text-gray-400 text-sm text-center py-8">No epics found for this board</p>
          ) : (
            <div className="ag-theme-quartz" style={{ height: Math.min(epicMetrics.length * 42 + 48, 520) }}>
              <AgGridReact<EpicMetrics>
                rowData={epicMetrics}
                columnDefs={epicColDefs}
                domLayout="normal"
                suppressMovableColumns
                defaultColDef={{ sortable: true, resizable: true, filter: true }}
                onRowClicked={(e) => {
                  if (e.data) navigate(`/epics/${e.data.epic.key}`)
                }}
              />
            </div>
          )}
        </CardContent>
      </Card>

    </div>
  )
}
