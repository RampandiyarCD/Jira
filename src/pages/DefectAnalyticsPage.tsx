import { useMemo } from 'react'
import { useSettingsStore } from '@/store/settingsStore'
import { useBoardAllIssues } from '@/hooks/useJira'
import { calcDefectMetrics } from '@/analytics/reportingAnalytics'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { CardSkeleton } from '@/components/ui/skeleton'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
  PieChart, Pie, Cell,
} from 'recharts'
import { CHART_AXIS_TICK, CHART_TOOLTIP_STYLE, CHART_GRID_PROPS } from '@/lib/constants'
import { Bug, AlertTriangle, Clock, TrendingDown } from 'lucide-react'

const COLORS = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#94a3b8']

export function DefectAnalyticsPage() {
  const { selectedBoardId } = useSettingsStore()
  const { data: issues = [], isLoading } = useBoardAllIssues(selectedBoardId)

  const metrics = useMemo(() => calcDefectMetrics(issues), [issues])

  if (!selectedBoardId) {
    return (
      <div className="p-6 text-center text-gray-400 mt-20">
        <p>Select a board in Settings to view defect analytics.</p>
      </div>
    )
  }

  if (isLoading) {
    return (
      <div className="p-6 grid grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 8 }).map((_, i) => <CardSkeleton key={i} />)}
      </div>
    )
  }

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Defect Analytics</h1>
        <p className="text-gray-500 text-sm">Bug density, resolution time, escape rate & trends</p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-gray-500 uppercase">Total Bugs</p>
                <p className="text-3xl font-bold text-red-600">{metrics.totalBugs}</p>
                <p className="text-xs text-gray-400">{metrics.openBugs} open · {metrics.resolvedBugs} resolved</p>
              </div>
              <Bug size={18} className="text-red-400" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-gray-500 uppercase">Bug Ratio</p>
                <p className="text-3xl font-bold text-orange-600">{Math.round(metrics.bugRatio * 100)}%</p>
                <p className="text-xs text-gray-400">of all issues are bugs</p>
              </div>
              <AlertTriangle size={18} className="text-orange-400" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-gray-500 uppercase">Avg Resolution</p>
                <p className="text-3xl font-bold text-blue-600">{Math.round(metrics.avgResolutionTimeDays)}d</p>
                <p className="text-xs text-gray-400">days to fix</p>
              </div>
              <Clock size={18} className="text-blue-400" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-gray-500 uppercase">Escape Rate</p>
                <p className="text-3xl font-bold text-purple-600">{Math.round(metrics.escapeRate * 100)}%</p>
                <p className="text-xs text-gray-400">bugs reopened</p>
              </div>
              <TrendingDown size={18} className="text-purple-400" />
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Bug trend by week */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Bug Trend (Created vs Resolved)</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={metrics.byWeek}>
                <CartesianGrid strokeDasharray={CHART_GRID_PROPS.strokeDasharray} />
                <XAxis dataKey="week" tick={{ fontSize: 10 }} />
                <YAxis tick={CHART_AXIS_TICK} />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                <Legend />
                <Bar dataKey="created" name="Bugs Created" fill="#ef4444" radius={[4, 4, 0, 0]} />
                <Bar dataKey="resolved" name="Bugs Resolved" fill="#22c55e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Bugs by priority pie */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">By Priority</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie
                  data={metrics.byPriority}
                  dataKey="count"
                  nameKey="priority"
                  cx="50%"
                  cy="50%"
                  outerRadius={90}
                  label
                >
                  {metrics.byPriority.map((_, idx) => (
                    <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Resolution time by priority */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Avg Resolution Time by Priority</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {metrics.byPriority.map(({ priority, count, avgDays }) => (
                <div key={priority} className="flex items-center gap-3">
                  <span className="text-sm text-gray-700 w-20">{priority}</span>
                  <div className="flex-1 bg-gray-100 rounded-full h-3 overflow-hidden">
                    <div
                      className="h-full bg-red-400 rounded-full transition-all"
                      style={{ width: `${Math.min(100, (avgDays / 30) * 100)}%` }}
                    />
                  </div>
                  <span className="text-sm font-semibold w-16 text-right">{avgDays}d avg</span>
                  <span className="text-xs text-gray-400 w-16 text-right">{count} bugs</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
