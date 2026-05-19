import { useMemo } from 'react'
import { useSettingsStore } from '@/store/settingsStore'
import { useBoardAllIssues } from '@/hooks/useJira'
import {
  calcFlowMetrics,
  calcCycleTimeHistogram,
  calcCycleTimeTrend,
  calcQueueTimeByStatus,
} from '@/analytics/flowMetrics'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { ChartSkeleton } from '@/components/ui/skeleton'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  LineChart, Line,
} from 'recharts'
import { CHART_AXIS_TICK, CHART_GRID_PROPS } from '@/lib/constants'

export function FlowPage() {
  const { selectedBoardId } = useSettingsStore()
  const { data: issues = [], isLoading } = useBoardAllIssues(selectedBoardId)

  const metrics = useMemo(() => calcFlowMetrics(issues), [issues])
  const histogram = useMemo(() => calcCycleTimeHistogram(issues), [issues])
  const trend = useMemo(() => calcCycleTimeTrend(issues), [issues])
  const queueTime = useMemo(() => calcQueueTimeByStatus(issues), [issues])

  if (!selectedBoardId) {
    return (
      <div className="p-6 text-center text-gray-400 mt-20">
        <p>Select a board in Settings to view flow metrics.</p>
      </div>
    )
  }

  if (isLoading) {
    return (
      <div className="p-6 grid grid-cols-1 lg:grid-cols-2 gap-4">
        {Array.from({ length: 4 }).map((_, i) => <ChartSkeleton key={i} />)}
      </div>
    )
  }

  const completed = issues.filter((i) => i.statusCategory === 'Done')

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Flow Metrics</h1>
        <p className="text-gray-500 text-sm">Cycle time, lead time, flow efficiency, and bottlenecks</p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-4">
            <div className="text-2xl font-bold text-blue-600">
              {metrics.avgCycleTimeHours > 0 ? `${Math.round(metrics.avgCycleTimeHours / 24)}d` : '–'}
            </div>
            <div className="text-xs text-gray-500">Avg Cycle Time</div>
            <div className="text-xs text-gray-400">Median: {metrics.medianCycleTimeHours > 0 ? `${Math.round(metrics.medianCycleTimeHours / 24)}d` : '–'}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className="text-2xl font-bold text-purple-600">
              {metrics.avgLeadTimeHours > 0 ? `${Math.round(metrics.avgLeadTimeHours / 24)}d` : '–'}
            </div>
            <div className="text-xs text-gray-500">Avg Lead Time</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className="text-2xl font-bold text-green-600">
              {metrics.flowEfficiency > 0 ? `${Math.round(metrics.flowEfficiency * 100)}%` : '–'}
            </div>
            <div className="text-xs text-gray-500">Flow Efficiency</div>
            <div className="text-xs text-gray-400">Active / Total time</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className="text-2xl font-bold text-orange-600">
              {metrics.throughputPerWeek > 0 ? metrics.throughputPerWeek.toFixed(1) : '–'}
            </div>
            <div className="text-xs text-gray-500">Throughput/Week</div>
            <div className="text-xs text-gray-400">{completed.length} issues done</div>
          </CardContent>
        </Card>
      </div>

      {/* Cycle time histogram */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle>Cycle Time Distribution</CardTitle>
          <CardDescription>How long issues take from active work to done</CardDescription>
        </CardHeader>
        <CardContent>
          {histogram.some((b) => b.count > 0) ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={histogram} margin={{ left: -20, right: 4, top: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray={CHART_GRID_PROPS.strokeDasharray} stroke="#f0f0f0" />
                <XAxis dataKey="label" tick={CHART_AXIS_TICK} />
                <YAxis tick={CHART_AXIS_TICK} />
                <Tooltip />
                <Bar dataKey="count" fill="#3b82f6" name="Issues" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-52 flex items-center justify-center text-gray-400 text-sm">
              No completed issues with changelog data
            </div>
          )}
        </CardContent>
      </Card>

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Cycle time trend */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>Cycle Time Trend</CardTitle>
            <CardDescription>Average cycle time by week</CardDescription>
          </CardHeader>
          <CardContent>
            {trend.length > 1 ? (
              <ResponsiveContainer width="100%" height={200}>
                <LineChart data={trend} margin={{ left: -20, right: 4, top: 4, bottom: 0 }}>
                  <CartesianGrid strokeDasharray={CHART_GRID_PROPS.strokeDasharray} stroke="#f0f0f0" />
                  <XAxis dataKey="period" tick={{ fontSize: 10 }} />
                  <YAxis tick={CHART_AXIS_TICK} unit="d" />
                  <Tooltip formatter={(v) => [`${typeof v === 'number' ? v.toFixed(1) : v}d`, 'Avg Cycle Time']} />
                  <Line type="monotone" dataKey="avgCycleTimeDays" stroke="#3b82f6" strokeWidth={2} dot={{ r: 3 }} name="Avg" />
                  <Line type="monotone" dataKey="medianCycleTimeDays" stroke="#10b981" strokeWidth={2} dot={{ r: 3 }} strokeDasharray="5 5" name="Median" />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-48 flex items-center justify-center text-gray-400 text-sm">
                Need more data for trend analysis
              </div>
            )}
          </CardContent>
        </Card>

        {/* Avg time in status */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>Queue Time by Status</CardTitle>
            <CardDescription>Average hours spent in each workflow status</CardDescription>
          </CardHeader>
          <CardContent>
            {queueTime.length > 0 ? (
              <div className="space-y-2 max-h-52 overflow-y-auto">
                {queueTime.slice(0, 10).map((q) => (
                  <div key={q.status} className="flex items-center gap-2 text-xs">
                    <div className="w-24 truncate text-gray-600 shrink-0">{q.status}</div>
                    <div className="flex-1 bg-gray-100 rounded-full h-2">
                      <div
                        className="h-2 rounded-full bg-blue-400"
                        style={{
                          width: `${Math.min(100, (q.avgHours / (queueTime[0]?.avgHours || 1)) * 100)}%`,
                        }}
                      />
                    </div>
                    <div className="w-12 text-right text-gray-500 shrink-0">
                      {q.avgHours > 24 ? `${(q.avgHours / 24).toFixed(1)}d` : `${Math.round(q.avgHours)}h`}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="h-48 flex items-center justify-center text-gray-400 text-sm">
                No status transition data
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* P85 note */}
      {metrics.p85CycleTimeHours > 0 && (
        <p className="text-xs text-gray-400">
          85th percentile cycle time: {Math.round(metrics.p85CycleTimeHours / 24)} days — 85% of issues complete within this time.
        </p>
      )}
    </div>
  )
}
