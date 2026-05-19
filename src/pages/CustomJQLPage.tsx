import { useState, useMemo, useCallback } from 'react'
import { useSettingsStore } from '@/store/settingsStore'
import { useBoardAllIssues } from '@/hooks/useJira'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { CardSkeleton } from '@/components/ui/skeleton'
import { Search, Download, Table, BarChart3 } from 'lucide-react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts'
import { CHART_AXIS_TICK, CHART_TOOLTIP_STYLE, CHART_GRID_PROPS } from '@/lib/constants'
import type { JiraIssue } from '@/models'
import { exportToCSV } from '@/components/ExportButton'

// Simple JQL parser for client-side filtering
function parseSimpleJQL(jql: string): { filters: Array<{field: string, value: string}>, searchTerm: string } {
  const filters: Array<{field: string, value: string}> = []
  let searchTerm = ''
  
  // Extract status filter
  const statusMatch = jql.match(/status\s*=\s*["']([^"']+)["']/i)
  if (statusMatch) filters.push({ field: 'status', value: statusMatch[1].toLowerCase() })
  
  // Extract type filter
  const typeMatch = jql.match(/(?:type|issuetype)\s*=\s*["']([^"']+)["']/i)
  if (typeMatch) filters.push({ field: 'type', value: typeMatch[1].toLowerCase() })
  
  // Extract priority filter
  const priorityMatch = jql.match(/priority\s*=\s*["']([^"']+)["']/i)
  if (priorityMatch) filters.push({ field: 'priority', value: priorityMatch[1].toLowerCase() })
  
  // Extract assignee filter
  const assigneeMatch = jql.match(/assignee\s*=\s*["']([^"']+)["']/i)
  if (assigneeMatch) filters.push({ field: 'assignee', value: assigneeMatch[1].toLowerCase() })
  
  // Extract epic filter
  const epicMatch = jql.match(/epic\s*=\s*["']([^"']+)["']/i)
  if (epicMatch) filters.push({ field: 'epic', value: epicMatch[1].toLowerCase() })
  
  // Extract simple text search from summary
  const summaryMatch = jql.match(/summary\s*~\s*["']([^"']+)["']/i)
  if (summaryMatch) searchTerm = summaryMatch[1].toLowerCase()
  
  return { filters, searchTerm }
}

function filterIssues(issues: JiraIssue[], jql: string): JiraIssue[] {
  if (!jql.trim()) return issues
  
  const { filters, searchTerm } = parseSimpleJQL(jql)
  
  return issues.filter(issue => {
    // Apply all filters
    for (const filter of filters) {
      if (filter.field === 'status' && !issue.status.toLowerCase().includes(filter.value)) return false
      if (filter.field === 'type' && !issue.issueType.toLowerCase().includes(filter.value)) return false
      if (filter.field === 'priority' && !issue.priority.toLowerCase().includes(filter.value)) return false
      if (filter.field === 'assignee') {
        const assigneeName = issue.assignee?.displayName?.toLowerCase() || ''
        if (!assigneeName.includes(filter.value)) return false
      }
      if (filter.field === 'epic') {
        const epicKey = issue.epicKey?.toLowerCase() || ''
        const epicName = issue.epicName?.toLowerCase() || ''
        if (!epicKey.includes(filter.value) && !epicName.includes(filter.value)) return false
      }
    }
    
    // Apply search term
    if (searchTerm && !issue.summary.toLowerCase().includes(searchTerm)) return false
    
    return true
  })
}

export function CustomJQLPage() {
  const { selectedBoardId } = useSettingsStore()
  const [jql, setJql] = useState('')
  const [submittedJql, setSubmittedJql] = useState('')
  const [view, setView] = useState<'table' | 'chart'>('table')

  // Use board issues endpoint instead of JQL search
  const { data: allIssues = [], isLoading } = useBoardAllIssues(selectedBoardId)
  
  // Filter client-side
  const issues = useMemo(() => 
    filterIssues(allIssues, submittedJql), 
    [allIssues, submittedJql]
  )

  const statusChart = useMemo(() => {
    const map = new Map<string, number>()
    for (const i of issues) {
      map.set(i.status, (map.get(i.status) ?? 0) + 1)
    }
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
  }, [issues])

  const typeChart = useMemo(() => {
    const map = new Map<string, number>()
    for (const i of issues) {
      map.set(i.issueType, (map.get(i.issueType) ?? 0) + 1)
    }
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
  }, [issues])

  const epicChart = useMemo(() => {
    const map = new Map<string, number>()
    for (const i of issues) {
      const epicName = i.epicName || 'No Epic'
      map.set(epicName, (map.get(epicName) ?? 0) + 1)
    }
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10) // Top 10 epics
  }, [issues])

  const handleSubmit = useCallback((e: React.FormEvent) => {
    e.preventDefault()
    setSubmittedJql(jql.trim())
  }, [jql])

  if (!selectedBoardId) {
    return (
      <div className="p-6 text-center text-gray-400 mt-20">
        <p>Select a board in Settings to use custom filters.</p>
      </div>
    )
  }

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Issue Filter Dashboard</h1>
        <p className="text-gray-500 text-sm">Filter board issues using simple JQL-like queries</p>
      </div>

      {/* Info Banner */}
      <Card className="border-blue-200 bg-blue-50">
        <CardContent className="pt-4">
          <p className="text-sm text-blue-800">
            ℹ️ <strong>Note:</strong> Using board issues endpoint with client-side filtering. 
            Supports: <code className="bg-blue-100 px-1 rounded">status = "In Progress"</code>,{' '}
            <code className="bg-blue-100 px-1 rounded">type = "Bug"</code>,{' '}
            <code className="bg-blue-100 px-1 rounded">priority = "High"</code>,{' '}
            <code className="bg-blue-100 px-1 rounded">assignee = "John"</code>,{' '}
            <code className="bg-blue-100 px-1 rounded">epic = "PROJ-123"</code>,{' '}
            <code className="bg-blue-100 px-1 rounded">summary ~ "API"</code>
          </p>
        </CardContent>
      </Card>

      {/* Filter Input */}
      <Card>
        <CardContent className="pt-5">
          <form onSubmit={handleSubmit} className="flex gap-3">
            <div className="flex-1 relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={jql}
                onChange={(e) => setJql(e.target.value)}
                placeholder='e.g. status = "In Progress" AND type = "Bug"'
                className="w-full pl-10 pr-4 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
            >
              Filter
            </button>
          </form>
          <p className="text-xs text-gray-400 mt-2">
            Examples: <code className="bg-gray-100 px-1 rounded">status = "Done"</code>,{' '}
            <code className="bg-gray-100 px-1 rounded">type = "Story"</code>,{' '}
            <code className="bg-gray-100 px-1 rounded">epic = "Sprint-1"</code>,{' '}
            <code className="bg-gray-100 px-1 rounded">summary ~ "login"</code>
          </p>
        </CardContent>
      </Card>

      {isLoading && (
        <div className="grid grid-cols-1 gap-4">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      )}

      {!isLoading && issues.length > 0 && (
        <>
          {/* Toolbar */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Badge variant="secondary">{issues.length} results</Badge>
              <button
                onClick={() => setView('table')}
                className={`p-1.5 rounded ${view === 'table' ? 'bg-blue-100 text-blue-700' : 'text-gray-400 hover:text-gray-600'}`}
              >
                <Table size={16} />
              </button>
              <button
                onClick={() => setView('chart')}
                className={`p-1.5 rounded ${view === 'chart' ? 'bg-blue-100 text-blue-700' : 'text-gray-400 hover:text-gray-600'}`}
              >
                <BarChart3 size={16} />
              </button>
            </div>
            <button
              onClick={() => exportToCSV(
                issues.map((i) => ({
                  key: i.key,
                  summary: i.summary,
                  type: i.issueType,
                  status: i.status,
                  priority: i.priority,
                  assignee: i.assignee?.displayName ?? '',
                  created: i.created.toISOString().split('T')[0],
                  resolved: i.resolutionDate?.toISOString().split('T')[0] ?? '',
                  storyPoints: String(i.storyPoints ?? ''),
                  cycleTimeHours: i.cycleTimeHours !== null ? String(Math.round(i.cycleTimeHours)) : '',
                  labels: i.labels.join('; '),
                })),
                `jql-export-${Date.now()}`,
                [
                  { key: 'key', header: 'Key' },
                  { key: 'summary', header: 'Summary' },
                  { key: 'type', header: 'Type' },
                  { key: 'status', header: 'Status' },
                  { key: 'priority', header: 'Priority' },
                  { key: 'assignee', header: 'Assignee' },
                  { key: 'created', header: 'Created' },
                  { key: 'resolved', header: 'Resolved' },
                  { key: 'storyPoints', header: 'Story Points' },
                  { key: 'cycleTimeHours', header: 'Cycle Time (h)' },
                  { key: 'labels', header: 'Labels' },
                ]
              )}
              className="flex items-center gap-2 px-3 py-1.5 text-sm border rounded-lg hover:bg-gray-50 transition-colors"
            >
              <Download size={14} />
              Export CSV
            </button>
          </div>

          {view === 'table' ? (
            <Card>
              <CardContent className="p-0 overflow-x-auto">
                <table className="w-full text-sm min-w-200">
                  <thead>
                    <tr className="border-b text-left text-xs text-gray-500 uppercase tracking-wide bg-gray-50">
                      <th className="px-3 py-2">Key</th>
                      <th className="px-3 py-2">Summary</th>
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2">Epic</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">Priority</th>
                      <th className="px-3 py-2">Assignee</th>
                      <th className="px-3 py-2">Points</th>
                      <th className="px-3 py-2">Created</th>
                    </tr>
                  </thead>
                  <tbody>
                    {issues.slice(0, 100).map((issue) => (
                      <tr key={issue.id} className="border-b last:border-0 hover:bg-gray-50">
                        <td className="px-3 py-2 font-mono text-blue-600 text-xs whitespace-nowrap">{issue.key}</td>
                        <td className="px-3 py-2 truncate max-w-xs">{issue.summary}</td>
                        <td className="px-3 py-2">{issue.issueType}</td>
                        <td className="px-3 py-2">
                          {issue.epicName ? (
                            <span className="text-xs bg-purple-100 text-purple-700 px-2 py-0.5 rounded">
                              {issue.epicName}
                            </span>
                          ) : (
                            <span className="text-gray-400 text-xs">—</span>
                          )}
                        </td>
                        <td className="px-3 py-2">
                          <span className={`inline-block px-1.5 py-0.5 rounded text-xs font-medium ${
                            issue.statusCategory === 'Done' ? 'bg-green-100 text-green-700' :
                            issue.statusCategory === 'In Progress' ? 'bg-blue-100 text-blue-700' :
                            'bg-gray-100 text-gray-700'
                          }`}>
                            {issue.status}
                          </span>
                        </td>
                        <td className="px-3 py-2">{issue.priority}</td>
                        <td className="px-3 py-2 text-gray-600">{issue.assignee?.displayName ?? '—'}</td>
                        <td className="px-3 py-2 text-center">{issue.storyPoints ?? '—'}</td>
                        <td className="px-3 py-2 text-xs text-gray-500 whitespace-nowrap">
                          {issue.created.toLocaleDateString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {issues.length > 100 && (
                  <p className="px-4 py-2 text-xs text-gray-400 border-t">Showing first 100 of {issues.length} results</p>
                )}
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">By Status</CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart data={statusChart} layout="vertical">
                      <CartesianGrid strokeDasharray={CHART_GRID_PROPS.strokeDasharray} horizontal={false} />
                      <XAxis type="number" tick={CHART_AXIS_TICK} />
                      <YAxis type="category" dataKey="name" width={100} tick={CHART_AXIS_TICK} />
                      <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                      <Bar dataKey="count" fill="#3b82f6" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">By Issue Type</CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart data={typeChart} layout="vertical">
                      <CartesianGrid strokeDasharray={CHART_GRID_PROPS.strokeDasharray} horizontal={false} />
                      <XAxis type="number" tick={CHART_AXIS_TICK} />
                      <YAxis type="category" dataKey="name" width={100} tick={CHART_AXIS_TICK} />
                      <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                      <Bar dataKey="count" fill="#8b5cf6" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">By Epic (Top 10)</CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart data={epicChart} layout="vertical">
                      <CartesianGrid strokeDasharray={CHART_GRID_PROPS.strokeDasharray} horizontal={false} />
                      <XAxis type="number" tick={CHART_AXIS_TICK} />
                      <YAxis type="category" dataKey="name" width={120} tick={CHART_AXIS_TICK} />
                      <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                      <Bar dataKey="count" fill="#a855f7" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>
          )}
        </>
      )}

      {!isLoading && submittedJql && issues.length === 0 && (
        <div className="text-center text-gray-400 mt-10">
          <p>No results found for this filter.</p>
        </div>
      )}

      {!isLoading && !submittedJql && (
        <div className="text-center text-gray-400 mt-10">
          <p>Enter a filter query and click "Filter" to search issues</p>
          <p className="text-xs mt-2">Currently showing {allIssues.length} issues from the selected board</p>
        </div>
      )}
    </div>
  )
}
