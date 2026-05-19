import { useMemo } from 'react'
import { useSettingsStore } from '@/store/settingsStore'
import { useBoardAllIssues } from '@/hooks/useJira'
import { calcCFD, calcCreatedVsResolved, calcBurndown, calcBurnup } from '@/analytics/cfdAnalytics'
import { calcLabelAnalysis, calcComponentAnalysis } from '@/analytics/reportingAnalytics'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { CardSkeleton } from '@/components/ui/skeleton'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
  LineChart, Line,
  BarChart, Bar,
} from 'recharts'
import { CHART_AXIS_TICK, CHART_TOOLTIP_STYLE, CHART_GRID_PROPS } from '@/lib/constants'

export function TrendsPage() {
  const { selectedBoardId } = useSettingsStore()
  const { data: allIssues = [], isLoading, activeSprint } = useBoardAllIssues(selectedBoardId)

  const activeIssues = useMemo(
    () => activeSprint ? allIssues.filter((i) => i.sprintIds.includes(activeSprint.id)) : [],
    [allIssues, activeSprint]
  )

  const cfd = useMemo(() => calcCFD(allIssues, 30), [allIssues])
  const createdVsResolved = useMemo(() => calcCreatedVsResolved(allIssues), [allIssues])
  const labels = useMemo(() => calcLabelAnalysis(allIssues), [allIssues])
  const components = useMemo(() => calcComponentAnalysis(allIssues), [allIssues])

  const burndown = useMemo(() => {
    if (!activeSprint?.startDate || !activeSprint?.endDate) return []
    return calcBurndown(activeIssues, activeSprint.startDate, activeSprint.endDate)
  }, [activeIssues, activeSprint])

  const burnup = useMemo(() => {
    if (!activeSprint?.startDate || !activeSprint?.endDate) return []
    return calcBurnup(activeIssues, activeSprint.startDate, activeSprint.endDate)
  }, [activeIssues, activeSprint])

  if (!selectedBoardId) {
    return (
      <div className="p-6 text-center text-gray-400 mt-20">
        <p>Select a board in Settings to view trends.</p>
      </div>
    )
  }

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
        <h1 className="text-2xl font-bold text-gray-900">Trends & Flow</h1>
        <p className="text-gray-500 text-sm">CFD, burndown, created vs resolved, labels & components</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Cumulative Flow Diagram */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Cumulative Flow Diagram (30 days)</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={cfd}>
                <CartesianGrid strokeDasharray={CHART_GRID_PROPS.strokeDasharray} />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                <YAxis tick={CHART_AXIS_TICK} />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                <Legend />
                <Area type="monotone" dataKey="Done" stackId="1" stroke="#22c55e" fill="#22c55e" fillOpacity={0.6} />
                <Area type="monotone" dataKey="In Progress" stackId="1" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.6} />
                <Area type="monotone" dataKey="To Do" stackId="1" stroke="#94a3b8" fill="#94a3b8" fillOpacity={0.6} />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Burndown */}
        {burndown.length > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Sprint Burndown</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={burndown}>
                  <CartesianGrid strokeDasharray={CHART_GRID_PROPS.strokeDasharray} />
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                  <YAxis tick={CHART_AXIS_TICK} />
                  <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                  <Legend />
                  <Line type="monotone" dataKey="ideal" stroke="#94a3b8" strokeDasharray="5 5" dot={false} />
                  <Line type="monotone" dataKey="actual" stroke="#ef4444" strokeWidth={2} connectNulls />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        )}

        {/* Burnup */}
        {burnup.length > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Sprint Burnup</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={burnup}>
                  <CartesianGrid strokeDasharray={CHART_GRID_PROPS.strokeDasharray} />
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                  <YAxis tick={CHART_AXIS_TICK} />
                  <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                  <Legend />
                  <Line type="monotone" dataKey="scope" stroke="#94a3b8" strokeWidth={2} name="Total Scope" />
                  <Line type="monotone" dataKey="completed" stroke="#22c55e" strokeWidth={2} name="Completed" />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        )}

        {/* Created vs Resolved */}
        <Card className={burndown.length === 0 ? 'lg:col-span-2' : ''}>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Created vs Resolved (weekly)</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={createdVsResolved.slice(-12)}>
                <CartesianGrid strokeDasharray={CHART_GRID_PROPS.strokeDasharray} />
                <XAxis dataKey="period" tick={{ fontSize: 10 }} />
                <YAxis tick={CHART_AXIS_TICK} />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                <Legend />
                <Bar dataKey="created" name="Created" fill="#ef4444" radius={[4, 4, 0, 0]} />
                <Bar dataKey="resolved" name="Resolved" fill="#22c55e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Labels */}
        {labels.length > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">By Label</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {labels.slice(0, 15).map(({ name, total, open, done, avgCycleTimeDays }) => (
                  <div key={name} className="flex items-center gap-2 text-sm">
                    <span className="w-28 truncate text-gray-700" title={name}>{name}</span>
                    <div className="flex-1 bg-gray-100 rounded-full h-2 overflow-hidden flex">
                      <div className="h-full bg-green-400" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
                      <div className="h-full bg-blue-400" style={{ width: `${total ? (open / total) * 100 : 0}%` }} />
                    </div>
                    <span className="text-xs font-medium w-6 text-right">{total}</span>
                    <span className="text-xs text-gray-400 w-12 text-right">{avgCycleTimeDays.toFixed(1)}d</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Components */}
        {components.length > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">By Component</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {components.slice(0, 15).map(({ name, total, open, done, avgCycleTimeDays }) => (
                  <div key={name} className="flex items-center gap-2 text-sm">
                    <span className="w-28 truncate text-gray-700" title={name}>{name}</span>
                    <div className="flex-1 bg-gray-100 rounded-full h-2 overflow-hidden flex">
                      <div className="h-full bg-green-400" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
                      <div className="h-full bg-blue-400" style={{ width: `${total ? (open / total) * 100 : 0}%` }} />
                    </div>
                    <span className="text-xs font-medium w-6 text-right">{total}</span>
                    <span className="text-xs text-gray-400 w-12 text-right">{avgCycleTimeDays.toFixed(1)}d</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
