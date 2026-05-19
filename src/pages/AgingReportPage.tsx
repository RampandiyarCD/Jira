import { useMemo } from 'react'
import { useSettingsStore } from '@/store/settingsStore'
import { useBoardAllIssues } from '@/hooks/useJira'
import { calcIssueAging, calcResolutionTimeTrend, calcSLAMetrics } from '@/analytics/reportingAnalytics'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { CardSkeleton } from '@/components/ui/skeleton'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  LineChart, Line,
} from 'recharts'
import { CHART_AXIS_TICK, CHART_TOOLTIP_STYLE, CHART_GRID_PROPS } from '@/lib/constants'
import { Clock, AlertCircle, ShieldCheck, ShieldAlert, Code2, TestTube2, Container } from 'lucide-react'

// Categorize ticket into Dev / QA / DevOps based on issue type, labels, and components
function categorizeTicket(issue: { issueType: string; labels: string[]; components: string[] }): 'Dev' | 'QA' | 'DevOps' | 'Other' {
  const type = issue.issueType.toLowerCase()
  const allTags = [...issue.labels, ...issue.components].map((t) => t.toLowerCase()).join(' ')

  // QA: bug types or QA/test labels
  if (/bug|defect/.test(type) || /qa|test|quality|automation|regression/.test(allTags)) return 'QA'
  // DevOps: infra/deploy labels or components
  if (/devops|infra|ci[\s/]cd|pipeline|deploy|terraform|kubernetes|k8s|docker|cloud|aws|azure|gcp|monitoring|sre|platform|release/.test(allTags)) return 'DevOps'
  // Dev: stories, tasks, sub-tasks, improvements
  if (/story|task|sub-task|subtask|improvement|feature|spike|tech.?debt|enhancement/.test(type) || /dev|feat|frontend|backend|api|ui|ux/.test(allTags)) return 'Dev'
  return 'Other'
}

export function AgingReportPage() {
  const { selectedBoardId } = useSettingsStore()
  const { data: issues = [], isLoading } = useBoardAllIssues(selectedBoardId)

  const aging = useMemo(() => calcIssueAging(issues), [issues])
  const resTrend = useMemo(() => calcResolutionTimeTrend(issues), [issues])
  const sla = useMemo(() => calcSLAMetrics(issues), [issues])

  // Categorize open issues by Dev / QA / DevOps based on ticket type & labels
  const categoryBreakdown = useMemo(() => {
    const open = issues.filter((i) => i.statusCategory !== 'Done')
    const groups: Record<'Dev' | 'QA' | 'DevOps' | 'Other', typeof open> = {
      Dev: [], QA: [], DevOps: [], Other: [],
    }
    for (const issue of open) {
      const cat = categorizeTicket(issue)
      groups[cat].push(issue)
    }
    // Build epic breakdown per category
    const buildEpicList = (items: typeof open) => {
      const map = new Map<string, number>()
      for (const i of items) {
        const name = i.epicName || 'No Epic'
        map.set(name, (map.get(name) ?? 0) + 1)
      }
      return [...map.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([name, count]) => ({ name, count }))
    }
    return {
      Dev: { total: groups.Dev.length, epics: buildEpicList(groups.Dev) },
      QA: { total: groups.QA.length, epics: buildEpicList(groups.QA) },
      DevOps: { total: groups.DevOps.length, epics: buildEpicList(groups.DevOps) },
      Other: { total: groups.Other.length, epics: buildEpicList(groups.Other) },
    }
  }, [issues])

  if (!selectedBoardId) {
    return (
      <div className="p-6 text-center text-gray-400 mt-20">
        <p>Select a board in Settings to view aging & SLA report.</p>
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

  const agingChartData = aging.map((b) => ({ name: b.label, count: b.count }))
  const totalOpen = aging.reduce((s, b) => s + b.count, 0)
  const criticalAging = aging[3].count + aging[4].count // 31+ days

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Issue Aging & SLA</h1>
        <p className="text-gray-500 text-sm">Open issue age distribution, resolution trends, and SLA compliance</p>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-5">
            <p className="text-xs text-gray-500 uppercase">Open Issues</p>
            <p className="text-3xl font-bold text-gray-800">{totalOpen}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-gray-500 uppercase">Critical Age (30+d)</p>
                <p className="text-3xl font-bold text-red-600">{criticalAging}</p>
              </div>
              <AlertCircle size={18} className="text-red-400" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-gray-500 uppercase">SLA Met</p>
                <p className="text-3xl font-bold text-green-600">{Math.round((1 - sla.breachRate) * 100)}%</p>
              </div>
              <ShieldCheck size={18} className="text-green-400" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-gray-500 uppercase">SLA Breached</p>
                <p className="text-3xl font-bold text-red-600">{sla.breached}</p>
              </div>
              <ShieldAlert size={18} className="text-red-400" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Dev / QA / DevOps breakdown by Epic */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Dev Card */}
        <Card className="border-l-4 border-l-blue-500">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Code2 size={16} className="text-blue-500" />
              Dev ({categoryBreakdown.Dev.total} issues)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 max-h-48 overflow-y-auto">
            {categoryBreakdown.Dev.epics.length === 0 ? (
              <p className="text-xs text-gray-400">No dev issues</p>
            ) : (
              categoryBreakdown.Dev.epics.map((e) => (
                <div key={e.name} className="flex items-center justify-between text-xs">
                  <span className="text-gray-700 truncate max-w-45">{e.name}</span>
                  <Badge variant="secondary" className="bg-blue-100 text-blue-700 text-[10px]">{e.count}</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* QA Card */}
        <Card className="border-l-4 border-l-green-500">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <TestTube2 size={16} className="text-green-500" />
              QA ({categoryBreakdown.QA.total} issues)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 max-h-48 overflow-y-auto">
            {categoryBreakdown.QA.epics.length === 0 ? (
              <p className="text-xs text-gray-400">No QA issues</p>
            ) : (
              categoryBreakdown.QA.epics.map((e) => (
                <div key={e.name} className="flex items-center justify-between text-xs">
                  <span className="text-gray-700 truncate max-w-45">{e.name}</span>
                  <Badge variant="secondary" className="bg-green-100 text-green-700 text-[10px]">{e.count}</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* DevOps Card */}
        <Card className="border-l-4 border-l-purple-500">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Container size={16} className="text-purple-500" />
              DevOps ({categoryBreakdown.DevOps.total} issues)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 max-h-48 overflow-y-auto">
            {categoryBreakdown.DevOps.epics.length === 0 ? (
              <p className="text-xs text-gray-400">No DevOps issues</p>
            ) : (
              categoryBreakdown.DevOps.epics.map((e) => (
                <div key={e.name} className="flex items-center justify-between text-xs">
                  <span className="text-gray-700 truncate max-w-45">{e.name}</span>
                  <Badge variant="secondary" className="bg-purple-100 text-purple-700 text-[10px]">{e.count}</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* "Other" epics if any */}
      {categoryBreakdown.Other.total > 0 && (
        <Card className="border-l-4 border-l-gray-400">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-gray-600">
              Other / Uncategorized ({categoryBreakdown.Other.total} issues)
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {categoryBreakdown.Other.epics.slice(0, 10).map((e) => (
              <Badge key={e.name} variant="secondary" className="text-[10px]">
                {e.name} ({e.count})
              </Badge>
            ))}
            {categoryBreakdown.Other.epics.length > 10 && (
              <span className="text-xs text-gray-400">+{categoryBreakdown.Other.epics.length - 10} more</span>
            )}
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Aging histogram */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Issue Age Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={agingChartData}>
                <CartesianGrid strokeDasharray={CHART_GRID_PROPS.strokeDasharray} />
                <XAxis dataKey="name" tick={CHART_AXIS_TICK} />
                <YAxis tick={CHART_AXIS_TICK} />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                <Bar dataKey="count" fill="#f97316" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Resolution time trend */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Avg Resolution Time Trend</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={240}>
              <LineChart data={resTrend}>
                <CartesianGrid strokeDasharray={CHART_GRID_PROPS.strokeDasharray} />
                <XAxis dataKey="week" tick={{ fontSize: 10 }} />
                <YAxis tick={CHART_AXIS_TICK} unit="d" />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                <Line type="monotone" dataKey="avgDays" stroke="#3b82f6" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* SLA by priority table */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Clock size={15} className="text-blue-400" />
              SLA Compliance by Priority
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-gray-500 uppercase tracking-wide">
                  <th className="px-4 py-2">Priority</th>
                  <th className="px-4 py-2">Target (days)</th>
                  <th className="px-4 py-2">Avg Actual</th>
                  <th className="px-4 py-2">Total</th>
                  <th className="px-4 py-2">Breached</th>
                  <th className="px-4 py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {sla.byPriority.map((row) => (
                  <tr key={row.priority} className="border-b last:border-0 hover:bg-gray-50">
                    <td className="px-4 py-2 font-medium">{row.priority}</td>
                    <td className="px-4 py-2">{row.target}d</td>
                    <td className="px-4 py-2 font-bold">{row.avg}d</td>
                    <td className="px-4 py-2">{row.total}</td>
                    <td className="px-4 py-2 text-red-600 font-medium">{row.breached}</td>
                    <td className="px-4 py-2">
                      <Badge
                        variant="secondary"
                        className={
                          row.avg <= row.target
                            ? 'bg-green-100 text-green-700'
                            : 'bg-red-100 text-red-700'
                        }
                      >
                        {row.avg <= row.target ? 'Met' : 'Breached'}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        {/* Aging detail table */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Critical Aging Issues (30+ days)</CardTitle>
          </CardHeader>
          <CardContent className="p-0 max-h-75 overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-white">
                <tr className="border-b text-left text-xs text-gray-500 uppercase tracking-wide">
                  <th className="px-4 py-2">Key</th>
                  <th className="px-4 py-2">Summary</th>
                  <th className="px-4 py-2">Epic</th>
                  <th className="px-4 py-2">Assignee</th>
                  <th className="px-4 py-2">Priority</th>
                  <th className="px-4 py-2 text-right">Days Open</th>
                </tr>
              </thead>
              <tbody>
                {[...aging[3].issues, ...aging[4].issues]
                  .sort((a, b) => b.days - a.days)
                  .slice(0, 30)
                  .map((item) => (
                    <tr key={item.key} className="border-b last:border-0 hover:bg-gray-50">
                      <td className="px-4 py-2 font-mono text-blue-600 text-xs">{item.key}</td>
                      <td className="px-4 py-2 truncate max-w-50">{item.summary}</td>
                      <td className="px-4 py-2 text-purple-600 text-xs">{item.epic}</td>
                      <td className="px-4 py-2 text-gray-600">{item.assignee}</td>
                      <td className="px-4 py-2">{item.priority}</td>
                      <td className="px-4 py-2 text-right font-bold text-red-600">{item.days}d</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
