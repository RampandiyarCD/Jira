import { useMemo } from 'react'
import { useSettingsStore } from '@/store/settingsStore'
import { useBoardAllIssues } from '@/hooks/useJira'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { CardSkeleton } from '@/components/ui/skeleton'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from 'recharts'
import { CHART_AXIS_TICK, CHART_TOOLTIP_STYLE, CHART_GRID_PROPS } from '@/lib/constants'
import { Clock, Timer, Users, AlertCircle } from 'lucide-react'
import type { JiraIssue } from '@/models'

interface TimeStats {
  totalEstimatedHours: number
  totalLoggedHours: number
  totalRemainingHours: number
  accuracy: number // logged / estimated
  issuesWithEstimate: number
  issuesWithLogs: number
  issuesOverEstimate: number
  byAssignee: { name: string; estimated: number; logged: number; remaining: number }[]
  byType: { name: string; estimated: number; logged: number }[]
}

function extractTimeTracking(issue: JiraIssue): {
  originalEstimate: number
  timeSpent: number
  remaining: number
} {
  const raw = issue.raw as Record<string, unknown>
  const tt = raw.timetracking as {
    originalEstimateSeconds?: number
    timeSpentSeconds?: number
    remainingEstimateSeconds?: number
  } | undefined

  return {
    originalEstimate: (tt?.originalEstimateSeconds ?? 0) / 3600,
    timeSpent: (tt?.timeSpentSeconds ?? 0) / 3600,
    remaining: (tt?.remainingEstimateSeconds ?? 0) / 3600,
  }
}

function calcTimeStats(issues: JiraIssue[]): TimeStats {
  let totalEstimatedHours = 0
  let totalLoggedHours = 0
  let totalRemainingHours = 0
  let issuesWithEstimate = 0
  let issuesWithLogs = 0
  let issuesOverEstimate = 0

  const assigneeMap = new Map<string, { estimated: number; logged: number; remaining: number }>()
  const typeMap = new Map<string, { estimated: number; logged: number }>()

  for (const issue of issues) {
    const { originalEstimate, timeSpent, remaining } = extractTimeTracking(issue)

    if (originalEstimate > 0) {
      totalEstimatedHours += originalEstimate
      issuesWithEstimate++
    }
    if (timeSpent > 0) {
      totalLoggedHours += timeSpent
      issuesWithLogs++
    }
    totalRemainingHours += remaining

    if (originalEstimate > 0 && timeSpent > originalEstimate) {
      issuesOverEstimate++
    }

    // By assignee
    const name = issue.assignee?.displayName ?? 'Unassigned'
    const aEntry = assigneeMap.get(name) ?? { estimated: 0, logged: 0, remaining: 0 }
    aEntry.estimated += originalEstimate
    aEntry.logged += timeSpent
    aEntry.remaining += remaining
    assigneeMap.set(name, aEntry)

    // By type
    const tEntry = typeMap.get(issue.issueType) ?? { estimated: 0, logged: 0 }
    tEntry.estimated += originalEstimate
    tEntry.logged += timeSpent
    typeMap.set(issue.issueType, tEntry)
  }

  const accuracy = totalEstimatedHours > 0 ? totalLoggedHours / totalEstimatedHours : 0

  const byAssignee = Array.from(assigneeMap.entries())
    .map(([name, data]) => ({ name, ...data }))
    .filter((a) => a.logged > 0 || a.estimated > 0)
    .sort((a, b) => b.logged - a.logged)

  const byType = Array.from(typeMap.entries())
    .map(([name, data]) => ({ name, ...data }))
    .sort((a, b) => b.logged - a.logged)

  return {
    totalEstimatedHours,
    totalLoggedHours,
    totalRemainingHours,
    accuracy,
    issuesWithEstimate,
    issuesWithLogs,
    issuesOverEstimate,
    byAssignee,
    byType,
  }
}

export function WorklogPage() {
  const { selectedBoardId } = useSettingsStore()
  const { data: issues = [], isLoading } = useBoardAllIssues(selectedBoardId)

  const stats = useMemo(() => calcTimeStats(issues), [issues])

  if (!selectedBoardId) {
    return (
      <div className="p-6 text-center text-gray-400 mt-20">
        <Clock size={40} className="mx-auto mb-3 opacity-40" />
        <p className="text-lg font-medium">No board selected</p>
        <p className="text-sm mt-1">Go to Settings and select a board to view time tracking.</p>
      </div>
    )
  }

  if (isLoading) {
    return (
      <div className="p-6 grid grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 6 }).map((_, i) => <CardSkeleton key={i} />)}
      </div>
    )
  }

  const accuracyColor = stats.accuracy >= 0.8 && stats.accuracy <= 1.2
    ? 'text-green-600'
    : stats.accuracy > 1.5 ? 'text-red-600' : 'text-yellow-600'

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Time Tracking</h1>
        <p className="text-gray-500 text-sm">Logged hours vs estimates, by assignee and issue type</p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-gray-500 uppercase">Estimated</p>
                <p className="text-3xl font-bold text-gray-800">{Math.round(stats.totalEstimatedHours)}h</p>
                <p className="text-xs text-gray-400">{stats.issuesWithEstimate} issues</p>
              </div>
              <Timer size={18} className="text-gray-400" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-gray-500 uppercase">Logged</p>
                <p className="text-3xl font-bold text-blue-600">{Math.round(stats.totalLoggedHours)}h</p>
                <p className="text-xs text-gray-400">{stats.issuesWithLogs} issues</p>
              </div>
              <Clock size={18} className="text-blue-400" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-gray-500 uppercase">Accuracy</p>
                <p className={`text-3xl font-bold ${accuracyColor}`}>{Math.round(stats.accuracy * 100)}%</p>
                <p className="text-xs text-gray-400">logged / estimated</p>
              </div>
              <Users size={18} className="text-green-400" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-gray-500 uppercase">Over Estimate</p>
                <p className="text-3xl font-bold text-red-600">{stats.issuesOverEstimate}</p>
                <p className="text-xs text-gray-400">issues exceeded</p>
              </div>
              <AlertCircle size={18} className="text-red-400" />
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* By Assignee chart */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Hours by Assignee</CardTitle>
          </CardHeader>
          <CardContent>
            {stats.byAssignee.length > 0 ? (
              <ResponsiveContainer width="100%" height={Math.max(200, stats.byAssignee.slice(0, 10).length * 40)}>
                <BarChart data={stats.byAssignee.slice(0, 10)} layout="vertical" margin={{ left: 8 }}>
                  <CartesianGrid strokeDasharray={CHART_GRID_PROPS.strokeDasharray} horizontal={false} />
                  <XAxis type="number" tick={CHART_AXIS_TICK} unit="h" />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={100}
                    tick={CHART_AXIS_TICK}
                    tickFormatter={(v: string) => v.length > 14 ? v.slice(0, 12) + '…' : v}
                  />
                  <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                  <Legend />
                  <Bar dataKey="estimated" name="Estimated" fill="#94a3b8" radius={[0, 4, 4, 0]} />
                  <Bar dataKey="logged" name="Logged" fill="#3b82f6" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-sm text-gray-400 text-center py-8">No time tracking data available</p>
            )}
          </CardContent>
        </Card>

        {/* By Issue Type chart */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Hours by Issue Type</CardTitle>
          </CardHeader>
          <CardContent>
            {stats.byType.length > 0 ? (
              <ResponsiveContainer width="100%" height={Math.max(200, stats.byType.length * 40)}>
                <BarChart data={stats.byType} layout="vertical" margin={{ left: 8 }}>
                  <CartesianGrid strokeDasharray={CHART_GRID_PROPS.strokeDasharray} horizontal={false} />
                  <XAxis type="number" tick={CHART_AXIS_TICK} unit="h" />
                  <YAxis type="category" dataKey="name" width={90} tick={CHART_AXIS_TICK} />
                  <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                  <Legend />
                  <Bar dataKey="estimated" name="Estimated" fill="#94a3b8" radius={[0, 4, 4, 0]} />
                  <Bar dataKey="logged" name="Logged" fill="#8b5cf6" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-sm text-gray-400 text-center py-8">No time tracking data available</p>
            )}
          </CardContent>
        </Card>

        {/* Accuracy table */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Estimation Accuracy by Person</CardTitle>
          </CardHeader>
          <CardContent className="p-0 max-h-80 overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-white">
                <tr className="border-b text-left text-xs text-gray-500 uppercase tracking-wide">
                  <th className="px-4 py-2">Assignee</th>
                  <th className="px-4 py-2 text-right">Estimated</th>
                  <th className="px-4 py-2 text-right">Logged</th>
                  <th className="px-4 py-2 text-right">Remaining</th>
                  <th className="px-4 py-2 text-right">Accuracy</th>
                </tr>
              </thead>
              <tbody>
                {stats.byAssignee.map((row) => {
                  const acc = row.estimated > 0 ? (row.logged / row.estimated) * 100 : 0
                  const accColor = acc >= 80 && acc <= 120 ? 'text-green-600' : acc > 150 ? 'text-red-600' : 'text-yellow-600'
                  return (
                    <tr key={row.name} className="border-b last:border-0 hover:bg-gray-50">
                      <td className="px-4 py-2 font-medium text-gray-800">{row.name}</td>
                      <td className="px-4 py-2 text-right">{Math.round(row.estimated)}h</td>
                      <td className="px-4 py-2 text-right font-bold">{Math.round(row.logged)}h</td>
                      <td className="px-4 py-2 text-right text-gray-500">{Math.round(row.remaining)}h</td>
                      <td className={`px-4 py-2 text-right font-bold ${accColor}`}>{Math.round(acc)}%</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
