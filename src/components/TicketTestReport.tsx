import { useState, useEffect } from 'react'
import { format } from 'date-fns'
import {
  X,
  CheckCircle2,
  XCircle,
  Clock,
  AlertCircle,
  Download,
  RefreshCw,
  BarChart3,
  Play,
  Zap,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { getTestExecutionsForIssue } from '@/services/zephyrService'
import { getLinkedTestIssuesForStory } from '@/services/jiraService'
import { normalizeIssue } from '@/services/normalizer'
import type { ZephyrTestExecution, JiraIssue } from '@/models'
import { useSettingsStore } from '@/store/settingsStore'

// ─── Test Ticket Interface ────────────────────────────────────────────────────

interface TestTicketData {
  key: string
  summary: string
  status: string
  statusCategory: 'To Do' | 'In Progress' | 'Done'
  issueType: string
  isAutomated: boolean
  assignee: string | null
  created: Date
  updated: Date
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function isAutomatedTest(execution: ZephyrTestExecution): boolean {
  const testName = (execution.testCaseName ?? '').toLowerCase()
  const comment = (execution.comment ?? '').toLowerCase()
  
  // Heuristics to identify automation
  return (
    testName.includes('automation') ||
    testName.includes('automated') ||
    testName.includes('selenium') ||
    testName.includes('cypress') ||
    testName.includes('api') ||
    testName.includes('unit') ||
    comment.includes('automation') ||
    comment.includes('automated')
  )
}

function isAutomatedTestTicket(issue: JiraIssue): boolean {
  const summary = issue.summary.toLowerCase()
  const labels = issue.labels.map(l => l.toLowerCase()).join(' ')
  const components = issue.components.map(c => c.toLowerCase()).join(' ')
  
  // Heuristics to identify automation test tickets
  return (
    summary.includes('automation') ||
    summary.includes('automated') ||
    summary.includes('selenium') ||
    summary.includes('cypress') ||
    summary.includes('api test') ||
    summary.includes('unit test') ||
    summary.includes('e2e') ||
    summary.includes('integration test') ||
    labels.includes('automation') ||
    labels.includes('automated') ||
    components.includes('automation') ||
    components.includes('automated')
  )
}

function getStatusIcon(statusName: string) {
  const s = statusName.toLowerCase()
  if (s.includes('pass')) return <CheckCircle2 className="h-4 w-4 text-green-600" />
  if (s.includes('fail')) return <XCircle className="h-4 w-4 text-red-600" />
  if (s.includes('block')) return <AlertCircle className="h-4 w-4 text-orange-600" />
  if (s.includes('progress') || s.includes('wip')) return <RefreshCw className="h-4 w-4 text-blue-600" />
  if (s.includes('done') || s.includes('closed') || s.includes('resolved')) return <CheckCircle2 className="h-4 w-4 text-green-600" />
  return <Clock className="h-4 w-4 text-gray-400" />
}

function getStatusColor(statusName: string): string {
  const s = statusName.toLowerCase()
  if (s.includes('pass')) return 'bg-green-100 text-green-700'
  if (s.includes('fail')) return 'bg-red-100 text-red-700'
  if (s.includes('block')) return 'bg-orange-100 text-orange-700'
  if (s.includes('progress') || s.includes('wip')) return 'bg-blue-100 text-blue-700'
  if (s.includes('done') || s.includes('closed') || s.includes('resolved')) return 'bg-green-100 text-green-700'
  return 'bg-gray-100 text-gray-600'
}

// ─── Stats Builder ────────────────────────────────────────────────────────────

interface TestReportStats {
  total: number
  passed: number
  failed: number
  blocked: number
  notExecuted: number
  inProgress: number
  passRate: number
  automated: number
  manual: number
  automationRate: number
}

function buildReportStats(executions: ZephyrTestExecution[]): TestReportStats {
  let passed = 0, failed = 0, blocked = 0, notExecuted = 0, inProgress = 0
  let automated = 0, manual = 0

  for (const exec of executions) {
    const s = exec.status.name.toLowerCase()
    if (s.includes('pass')) passed++
    else if (s.includes('fail')) failed++
    else if (s.includes('block')) blocked++
    else if (s.includes('progress') || s.includes('wip')) inProgress++
    else notExecuted++

    if (isAutomatedTest(exec)) {
      automated++
    } else {
      manual++
    }
  }

  const total = executions.length
  const passRate = total > 0 ? (passed / total) * 100 : 0
  const automationRate = total > 0 ? (automated / total) * 100 : 0

  return {
    total,
    passed,
    failed,
    blocked,
    notExecuted,
    inProgress,
    passRate,
    automated,
    manual,
    automationRate,
  }
}

// Build stats from Jira data (for Stories, Bugs and other non-Task types)
function buildJiraBasedStats(issue: JiraIssue): TestReportStats {
  // Calculate basic metrics from Jira issue data
  const isDone = issue.statusCategory === 'Done'
  const isInProgress = issue.statusCategory === 'In Progress'
  const isBlocked = issue.blockers.length > 0
  
  // For stories/bugs: treat completion as "passed", reopens as "failed"
  const passed = isDone ? 1 : 0
  const failed = issue.reopenCount
  const blocked = isBlocked && !isDone ? 1 : 0
  const inProgress = isInProgress ? 1 : 0
  const notExecuted = !isDone && !isInProgress && !isBlocked ? 1 : 0
  
  const total = 1 // Single issue being analyzed
  const passRate = isDone ? 100 : 0
  
  return {
    total,
    passed,
    failed,
    blocked,
    notExecuted,
    inProgress,
    passRate,
    automated: 0, // N/A for Jira-based reports
    manual: 1,
    automationRate: 0,
  }
}

// Build stats from test ticket data (for Stories with related test tickets)
function buildTestTicketStats(testTickets: TestTicketData[]): TestReportStats {
  let passed = 0, notExecuted = 0, inProgress = 0
  let automated = 0, manual = 0
  const failed = 0
  const blocked = 0

  for (const ticket of testTickets) {
    // Count by status
    if (ticket.statusCategory === 'Done') {
      passed++
    } else if (ticket.statusCategory === 'In Progress') {
      inProgress++
    } else {
      notExecuted++
    }

    // Count automation vs manual
    if (ticket.isAutomated) {
      automated++
    } else {
      manual++
    }
  }

  const total = testTickets.length
  const passRate = total > 0 ? (passed / total) * 100 : 0
  const automationRate = total > 0 ? (automated / total) * 100 : 0

  return {
    total,
    passed,
    failed,
    blocked,
    notExecuted,
    inProgress,
    passRate,
    automated,
    manual,
    automationRate,
  }
}

// ─── Export Functionality ─────────────────────────────────────────────────────

function exportReportAsJSON(issue: JiraIssue, stats: TestReportStats, executions: ZephyrTestExecution[]) {
  const report = {
    issueKey: issue.key,
    issueSummary: issue.summary,
    issueType: issue.issueType,
    issueStatus: issue.status,
    generatedAt: new Date().toISOString(),
    statistics: stats,
    executions: executions.map(exec => ({
      id: exec.id,
      key: exec.key,
      testCaseName: exec.testCaseName,
      status: exec.status.name,
      statusColor: exec.status.color,
      testCycleName: exec.testCycleName,
      executedBy: exec.executedBy?.displayName,
      actualEndDate: exec.actualEndDate,
      isAutomated: isAutomatedTest(exec),
      comment: exec.comment,
    })),
  }

  const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `test-report-${issue.key}-${format(new Date(), 'yyyy-MM-dd')}.json`
  a.click()
  URL.revokeObjectURL(url)
}

function exportReportAsCSV(issue: JiraIssue, executions: ZephyrTestExecution[]) {
  const headers = ['Test Case', 'Status', 'Type', 'Test Cycle', 'Executed By', 'End Date']
  const rows = executions.map(exec => [
    exec.testCaseName ?? exec.testCaseKey,
    exec.status.name,
    isAutomatedTest(exec) ? 'Automation' : 'Manual',
    exec.testCycleName ?? '',
    exec.executedBy?.displayName ?? '',
    exec.actualEndDate ? format(new Date(exec.actualEndDate), 'yyyy-MM-dd HH:mm') : '',
  ])

  const csv = [
    headers.join(','),
    ...rows.map(row => row.map(cell => `"${cell}"`).join(',')),
  ].join('\n')

  const blob = new Blob([csv], { type: 'text/csv' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `test-report-${issue.key}-${format(new Date(), 'yyyy-MM-dd')}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

function exportJiraReportAsCSV(issue: JiraIssue) {
  const headers = ['Field', 'Value']
  const rows = [
    ['Issue Key', issue.key],
    ['Type', issue.issueType],
    ['Status', issue.status],
    ['Priority', issue.priority || 'None'],
    ['Assignee', issue.assignee?.displayName || 'Unassigned'],
    ['Reporter', issue.reporter?.displayName || 'Unknown'],
    ['Created', format(issue.created, 'yyyy-MM-dd HH:mm')],
    ['Updated', format(issue.updated, 'yyyy-MM-dd HH:mm')],
    ['Resolved', issue.resolutionDate ? format(issue.resolutionDate, 'yyyy-MM-dd HH:mm') : 'Not resolved'],
    ['Reopen Count', String(issue.reopenCount)],
    ['Cycle Time (hours)', issue.cycleTimeHours ? String(Math.round(issue.cycleTimeHours)) : 'N/A'],
    ['Blocked Duration (hours)', String(Math.round(issue.blockedDurationHours))],
  ]

  const csv = [
    headers.join(','),
    ...rows.map(row => row.map(cell => `"${cell}"`).join(',')),
  ].join('\n')

  const blob = new Blob([csv], { type: 'text/csv' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `issue-report-${issue.key}-${format(new Date(), 'yyyy-MM-dd')}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

function exportTestTicketsAsCSV(issue: JiraIssue, testTickets: TestTicketData[]) {
  const headers = ['Test Key', 'Summary', 'Type', 'Status', 'Assignee', 'Created', 'Updated']
  const rows = testTickets.map(ticket => [
    ticket.key,
    ticket.summary,
    ticket.isAutomated ? 'Automation' : 'Manual',
    ticket.status,
    ticket.assignee ?? 'Unassigned',
    format(ticket.created, 'yyyy-MM-dd HH:mm'),
    format(ticket.updated, 'yyyy-MM-dd HH:mm'),
  ])

  const csv = [
    headers.join(','),
    ...rows.map(row => row.map(cell => `"${cell}"`).join(',')),
  ].join('\n')

  const blob = new Blob([csv], { type: 'text/csv' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `test-tickets-${issue.key}-${format(new Date(), 'yyyy-MM-dd')}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

function exportTestTicketsAsJSON(issue: JiraIssue, stats: TestReportStats, testTickets: TestTicketData[]) {
  const report = {
    issueKey: issue.key,
    issueSummary: issue.summary,
    issueType: issue.issueType,
    issueStatus: issue.status,
    generatedAt: new Date().toISOString(),
    statistics: stats,
    testTickets: testTickets.map(ticket => ({
      key: ticket.key,
      summary: ticket.summary,
      status: ticket.status,
      statusCategory: ticket.statusCategory,
      issueType: ticket.issueType,
      isAutomated: ticket.isAutomated,
      assignee: ticket.assignee,
      created: ticket.created.toISOString(),
      updated: ticket.updated.toISOString(),
    })),
  }

  const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `test-tickets-report-${issue.key}-${format(new Date(), 'yyyy-MM-dd')}.json`
  a.click()
  URL.revokeObjectURL(url)
}

// ─── Main Component ───────────────────────────────────────────────────────────

interface TicketTestReportProps {
  issue: JiraIssue
  onClose: () => void
}

export function TicketTestReport({ issue, onClose }: TicketTestReportProps) {
  const [executions, setExecutions] = useState<ZephyrTestExecution[]>([])
  const [testTickets, setTestTickets] = useState<TestTicketData[]>([])
  const [stats, setStats] = useState<TestReportStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const jiraBaseUrl = useSettingsStore((s) => s.jiraBaseUrl)
  const zephyrAccessKey = useSettingsStore((s) => s.zephyrAccessKey)
  const zephyrSecretKey = useSettingsStore((s) => s.zephyrSecretKey)

  // Determine the type of report to show
  const issueTypeLower = issue.issueType.toLowerCase()
  const isStory = issueTypeLower.includes('story')
  const isTask = issueTypeLower.includes('task') || executions.length > 0
  const showTestTicketReport = isStory && testTickets.length > 0

  const handleRefresh = () => {
    setRefreshKey(prev => prev + 1)
  }

  // Load test data when issue changes or refresh is triggered
  useEffect(() => {
    let cancelled = false
    const fetchData = async () => {
      setLoading(true)
      setError(null)

      try {
        const issueTypeLower = issue.issueType.toLowerCase()
        const isStoryType = issueTypeLower.includes('story')
        
        // For Story types, first try Zephyr test executions (test cases linked to story)
        if (isStoryType && zephyrAccessKey && zephyrSecretKey) {
          try {
            const zephyrData = await getTestExecutionsForIssue(issue.key)
            if (!cancelled) {
              if (zephyrData.length > 0) {
                // Found Zephyr test executions for this story
                setExecutions(zephyrData)
                setStats(buildReportStats(zephyrData))
                setTestTickets([])
                return
              }
            }
          } catch (zephyrError) {
            // Zephyr fetch failed, will fall back to test tickets
            console.warn('Zephyr fetch failed for story, falling back to test tickets:', zephyrError)
          }
          
          // No Zephyr executions found, try linked test tickets as fallback
          const rawTestIssues = await getLinkedTestIssuesForStory(issue.key)
          if (!cancelled) {
            if (rawTestIssues.length > 0) {
              // Normalize and convert to TestTicketData
              const normalizedIssues = rawTestIssues.map(normalizeIssue)
              const testTicketData: TestTicketData[] = normalizedIssues.map(ti => ({
                key: ti.key,
                summary: ti.summary,
                status: ti.status,
                statusCategory: ti.statusCategory,
                issueType: ti.issueType,
                isAutomated: isAutomatedTestTicket(ti),
                assignee: ti.assignee?.displayName ?? null,
                created: ti.created,
                updated: ti.updated,
              }))
              setTestTickets(testTicketData)
              setStats(buildTestTicketStats(testTicketData))
              setExecutions([])
            } else {
              // No test tickets found either
              setTestTickets([])
              setStats(null)
              setExecutions([])
            }
          }
        } else if (isStoryType) {
          // Story type but Zephyr not configured - fetch linked test tickets
          const rawTestIssues = await getLinkedTestIssuesForStory(issue.key)
          if (!cancelled) {
            if (rawTestIssues.length > 0) {
              const normalizedIssues = rawTestIssues.map(normalizeIssue)
              const testTicketData: TestTicketData[] = normalizedIssues.map(ti => ({
                key: ti.key,
                summary: ti.summary,
                status: ti.status,
                statusCategory: ti.statusCategory,
                issueType: ti.issueType,
                isAutomated: isAutomatedTestTicket(ti),
                assignee: ti.assignee?.displayName ?? null,
                created: ti.created,
                updated: ti.updated,
              }))
              setTestTickets(testTicketData)
              setStats(buildTestTicketStats(testTicketData))
              setExecutions([])
            } else {
              setTestTickets([])
              setStats(null)
              setExecutions([])
            }
          }
        } else {
          // For Task types and others, try Zephyr first
          if (zephyrAccessKey && zephyrSecretKey) {
            const data = await getTestExecutionsForIssue(issue.key)
            if (!cancelled) {
              // If we have test executions from Zephyr, use them
              if (data.length > 0) {
                setExecutions(data)
                setStats(buildReportStats(data))
                setTestTickets([])
              } else {
                // No Zephyr executions found, fall back to Jira-based stats
                setExecutions([])
                setTestTickets([])
                setStats(buildJiraBasedStats(issue))
              }
            }
          } else {
            // Zephyr not configured, use Jira-based report
            if (!cancelled) {
              setExecutions([])
              setTestTickets([])
              setStats(buildJiraBasedStats(issue))
            }
          }
        }
      } catch (err) {
        if (!cancelled) {
          const errorMessage = err instanceof Error ? err.message : 'Failed to load test data'
          if (errorMessage.includes('404')) {
            setError('API endpoint not found. Please verify your configuration in Settings.')
          } else if (errorMessage.includes('401') || errorMessage.includes('403')) {
            setError('Authentication failed. Please check your credentials in Settings.')
          } else {
            setError(errorMessage)
          }
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }
    void fetchData()
    return () => {
      cancelled = true
    }
  }, [issue, refreshKey, zephyrAccessKey, zephyrSecretKey])

  // Lock body scroll
  useEffect(() => {
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth
    document.body.style.overflow = 'hidden'
    document.body.style.paddingRight = `${scrollbarWidth}px`
    return () => {
      document.body.style.overflow = ''
      document.body.style.paddingRight = ''
    }
  }, [])

  // Escape key handler
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [onClose])

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/40 z-50"
        onClick={onClose}
      />
      
      {/* Modal */}
      <div className="fixed inset-4 md:inset-10 lg:inset-20 bg-white rounded-lg shadow-2xl z-50 flex flex-col overflow-hidden">
        
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-gray-200 shrink-0">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-2">
              <BarChart3 className="h-5 w-5 text-blue-600" />
              <h2 className="text-lg font-bold text-gray-900">
                {isStory && isTask ? 'Story Test Execution Report' : showTestTicketReport ? 'Test Ticket Analysis Report' : isTask ? 'Test Execution Report' : 'Zephyr Report'}
              </h2>
              {isStory && (isTask || showTestTicketReport) && (
                <Badge variant="outline" className="text-xs">
                  Story Test Coverage
                </Badge>
              )}
              {!isTask && !showTestTicketReport && (
                <Badge variant="outline" className="text-xs">
                  Jira Data
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <a
                href={`${jiraBaseUrl}/browse/${issue.key}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-bold text-blue-600 hover:underline"
              >
                {issue.key}
              </a>
              <span className="text-sm text-gray-600">{issue.summary}</span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              size="sm"
              variant="outline"
              onClick={handleRefresh}
              disabled={loading}
              className="gap-2"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-700 transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          
          {loading && (
            <div className="flex items-center justify-center h-64">
              <RefreshCw className="h-8 w-8 animate-spin text-blue-600" />
            </div>
          )}

          {error && (
            <div className="flex items-center justify-center h-64">
              <div className="text-center max-w-md">
                <AlertCircle className="h-12 w-12 text-red-500 mx-auto mb-3" />
                <p className="text-red-600 font-medium mb-2">{error}</p>
                {error.includes('not configured') && (
                  <a
                    href="/settings"
                    className="text-sm text-blue-600 hover:underline"
                  >
                    Go to Settings to configure credentials
                  </a>
                )}
              </div>
            </div>
          )}

          {!loading && !error && isStory && testTickets.length === 0 && executions.length === 0 && (
            <div className="flex items-center justify-center h-64">
              <div className="text-center max-w-md">
                <AlertCircle className="h-12 w-12 text-gray-400 mx-auto mb-3" />
                <p className="text-gray-600 font-medium mb-2">No Test Data Found</p>
                <p className="text-sm text-gray-500">
                  This Story does not have any Zephyr test executions or linked test tickets. 
                  {zephyrAccessKey && zephyrSecretKey 
                    ? "Test cases can be linked to this Story in Zephyr, or test tickets (Test type issues) can be linked via Jira issue links."
                    : "Configure Zephyr in Settings to see test executions, or link test tickets (Test type issues) to this Story."}
                </p>
              </div>
            </div>
          )}

          {!loading && !error && stats && (
            <div className="space-y-6">
              
              {/* Info banner for Story types with test executions */}
              {isStory && isTask && (
                <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                  <p className="text-sm text-green-800">
                    <strong>Zephyr Test Execution Report:</strong> This Story has Zephyr test cases/executions linked to it. 
                    The report shows test execution status with automation vs manual categorization.
                  </p>
                </div>
              )}
              
              {/* Info banner for Story types with test tickets */}
              {showTestTicketReport && (
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                  <p className="text-sm text-blue-800">
                    <strong>Test Ticket Analysis:</strong> This report shows test tickets (Test type issues) that are linked to this Story. 
                    Analysis includes automation vs manual test categorization.
                  </p>
                </div>
              )}
              
              {/* Info banner for non-Task types without test tickets */}
              {!isTask && !showTestTicketReport && (
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                  <p className="text-sm text-blue-800">
                    <strong>Note:</strong> This is a Jira-based analysis report for {issue.issueType} tickets. 
                    Test execution data from Zephyr is only available for Task tickets.
                  </p>
                </div>
              )}
              
              {/* Summary Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <Card>
                  <CardContent className="pt-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs text-gray-500 mb-1">
                          {isStory && isTask ? 'Total Test Cases' : showTestTicketReport ? 'Total Test Tickets' : isTask ? 'Total Tests' : 'Issue Status'}
                        </p>
                        <p className="text-2xl font-bold text-gray-900">
                          {showTestTicketReport || isTask ? stats.total : issue.status}
                        </p>
                      </div>
                      <Play className="h-8 w-8 text-gray-400" />
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="pt-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs text-gray-500 mb-1">
                          {showTestTicketReport ? 'Completed Rate' : 'Pass Rate'}
                        </p>
                        <p className={`text-2xl font-bold ${stats.passRate >= 80 ? 'text-green-600' : stats.passRate >= 60 ? 'text-yellow-600' : 'text-red-600'}`}>
                          {stats.passRate.toFixed(1)}%
                        </p>
                      </div>
                      <CheckCircle2 className="h-8 w-8 text-green-500" />
                    </div>
                  </CardContent>
                </Card>

                {(isTask || showTestTicketReport) ? (
                  <>
                    <Card>
                      <CardContent className="pt-6">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-xs text-gray-500 mb-1">Automation</p>
                            <p className="text-2xl font-bold text-blue-600">{stats.automated}</p>
                            <p className="text-xs text-gray-400">{stats.automationRate.toFixed(0)}% of tests</p>
                          </div>
                          <Zap className="h-8 w-8 text-blue-500" />
                        </div>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardContent className="pt-6">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-xs text-gray-500 mb-1">Manual</p>
                            <p className="text-2xl font-bold text-purple-600">{stats.manual}</p>
                            <p className="text-xs text-gray-400">{(100 - stats.automationRate).toFixed(0)}% of tests</p>
                          </div>
                          <Clock className="h-8 w-8 text-purple-500" />
                        </div>
                      </CardContent>
                    </Card>
                  </>
                ) : (
                  <>
                    <Card>
                      <CardContent className="pt-6">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-xs text-gray-500 mb-1">Reopened</p>
                            <p className="text-2xl font-bold text-orange-600">{issue.reopenCount}</p>
                            <p className="text-xs text-gray-400">times</p>
                          </div>
                          <RefreshCw className="h-8 w-8 text-orange-500" />
                        </div>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardContent className="pt-6">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-xs text-gray-500 mb-1">Priority</p>
                            <p className="text-2xl font-bold text-purple-600">{issue.priority || 'None'}</p>
                          </div>
                          <AlertCircle className="h-8 w-8 text-purple-500" />
                        </div>
                      </CardContent>
                    </Card>
                  </>
                )}
              </div>

              {/* Status Breakdown */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Status Breakdown</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                    <div className="text-center">
                      <div className="text-3xl font-bold text-green-600">{stats.passed}</div>
                      <div className="text-xs text-gray-500 mt-1">Passed</div>
                    </div>
                    <div className="text-center">
                      <div className="text-3xl font-bold text-red-600">{stats.failed}</div>
                      <div className="text-xs text-gray-500 mt-1">Failed</div>
                    </div>
                    <div className="text-center">
                      <div className="text-3xl font-bold text-orange-600">{stats.blocked}</div>
                      <div className="text-xs text-gray-500 mt-1">Blocked</div>
                    </div>
                    <div className="text-center">
                      <div className="text-3xl font-bold text-blue-600">{stats.inProgress}</div>
                      <div className="text-xs text-gray-500 mt-1">In Progress</div>
                    </div>
                    <div className="text-center">
                      <div className="text-3xl font-bold text-gray-400">{stats.notExecuted}</div>
                      <div className="text-xs text-gray-500 mt-1">Not Executed</div>
                    </div>
                  </div>
                  
                  {/* Progress bar */}
                  <div className="mt-4 h-3 w-full bg-gray-100 rounded-full overflow-hidden flex">
                    {stats.passed > 0 && (
                      <div
                        className="bg-green-500 h-full"
                        style={{ width: `${(stats.passed / stats.total) * 100}%` }}
                        title={`${stats.passed} Passed`}
                      />
                    )}
                    {stats.failed > 0 && (
                      <div
                        className="bg-red-500 h-full"
                        style={{ width: `${(stats.failed / stats.total) * 100}%` }}
                        title={`${stats.failed} Failed`}
                      />
                    )}
                    {stats.blocked > 0 && (
                      <div
                        className="bg-orange-500 h-full"
                        style={{ width: `${(stats.blocked / stats.total) * 100}%` }}
                        title={`${stats.blocked} Blocked`}
                      />
                    )}
                    {stats.inProgress > 0 && (
                      <div
                        className="bg-blue-500 h-full"
                        style={{ width: `${(stats.inProgress / stats.total) * 100}%` }}
                        title={`${stats.inProgress} In Progress`}
                      />
                    )}
                    {stats.notExecuted > 0 && (
                      <div
                        className="bg-gray-300 h-full"
                        style={{ width: `${(stats.notExecuted / stats.total) * 100}%` }}
                        title={`${stats.notExecuted} Not Executed`}
                      />
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* Detailed Executions or Jira Activity */}
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle className="text-base">
                    {isStory && isTask 
                      ? 'Zephyr Test Case Executions' 
                      : showTestTicketReport 
                        ? 'Related Test Tickets' 
                        : isTask 
                          ? 'Test Execution Details' 
                          : 'Issue Activity'}
                  </CardTitle>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => 
                        showTestTicketReport 
                          ? exportTestTicketsAsCSV(issue, testTickets)
                          : isTask 
                            ? exportReportAsCSV(issue, executions) 
                            : exportJiraReportAsCSV(issue)
                      }
                      className="gap-2"
                    >
                      <Download className="h-4 w-4" />
                      CSV
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => 
                        showTestTicketReport
                          ? exportTestTicketsAsJSON(issue, stats, testTickets)
                          : exportReportAsJSON(issue, stats, executions)
                      }
                      className="gap-2"
                    >
                      <Download className="h-4 w-4" />
                      JSON
                    </Button>
                  </div>
                </CardHeader>
                <CardContent>
                  {showTestTicketReport && testTickets.length === 0 ? (
                    <p className="text-center text-gray-400 py-8">No test tickets found linked to this Story</p>
                  ) : showTestTicketReport ? (
                    <div className="space-y-2 max-h-96 overflow-y-auto">
                      {testTickets.map((ticket) => (
                        <div
                          key={ticket.key}
                          className="flex items-start gap-3 p-3 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
                        >
                          <div className="shrink-0 mt-0.5">
                            {getStatusIcon(ticket.status)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap mb-1">
                              <a
                                href={`${jiraBaseUrl}/browse/${ticket.key}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-sm font-medium text-blue-600 hover:underline"
                              >
                                {ticket.key}
                              </a>
                              <Badge variant="outline" className={getStatusColor(ticket.status)}>
                                {ticket.status}
                              </Badge>
                              <Badge variant={ticket.isAutomated ? 'default' : 'secondary'} className="text-xs">
                                {ticket.isAutomated ? 'Automation' : 'Manual'}
                              </Badge>
                            </div>
                            <div className="text-sm text-gray-700 mb-1">
                              {ticket.summary}
                            </div>
                            <div className="text-xs text-gray-500 space-y-0.5">
                              {ticket.assignee && (
                                <div>Assignee: {ticket.assignee}</div>
                              )}
                              <div>Updated: {format(ticket.updated, 'MMM dd, yyyy HH:mm')}</div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : isTask && executions.length === 0 ? (
                    <p className="text-center text-gray-400 py-8">No test executions found for this ticket</p>
                  ) : isTask ? (
                    <div className="space-y-2 max-h-96 overflow-y-auto">
                      {executions.map((exec) => (
                        <div
                          key={exec.id}
                          className="flex items-start gap-3 p-3 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
                        >
                          <div className="shrink-0 mt-0.5">
                            {getStatusIcon(exec.status.name)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap mb-1">
                              <span className="text-sm font-medium text-gray-900">
                                {exec.testCaseName ?? exec.testCaseKey}
                              </span>
                              <Badge variant="outline" className={getStatusColor(exec.status.name)}>
                                {exec.status.name}
                              </Badge>
                              <Badge variant={isAutomatedTest(exec) ? 'default' : 'secondary'} className="text-xs">
                                {isAutomatedTest(exec) ? 'Automation' : 'Manual'}
                              </Badge>
                            </div>
                            <div className="text-xs text-gray-500 space-y-0.5">
                              {exec.testCycleName && (
                                <div>Cycle: {exec.testCycleName}</div>
                              )}
                              {exec.executedBy && (
                                <div>Executed by: {exec.executedBy.displayName}</div>
                              )}
                              {exec.actualEndDate && (
                                <div>Completed: {format(new Date(exec.actualEndDate), 'MMM dd, yyyy HH:mm')}</div>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    // Jira-based activity for non-Task tickets
                    <div className="space-y-4">
                      {/* Issue Details */}
                      <div className="bg-gray-50 rounded-lg p-4">
                        <h4 className="text-sm font-semibold text-gray-700 mb-3">Issue Details</h4>
                        <div className="grid grid-cols-2 gap-3 text-sm">
                          <div>
                            <span className="text-gray-500">Type:</span>
                            <span className="ml-2 font-medium">{issue.issueType}</span>
                          </div>
                          <div>
                            <span className="text-gray-500">Status:</span>
                            <span className="ml-2 font-medium">{issue.status}</span>
                          </div>
                          <div>
                            <span className="text-gray-500">Priority:</span>
                            <span className="ml-2 font-medium">{issue.priority || 'None'}</span>
                          </div>
                          <div>
                            <span className="text-gray-500">Assignee:</span>
                            <span className="ml-2 font-medium">{issue.assignee?.displayName || 'Unassigned'}</span>
                          </div>
                          <div>
                            <span className="text-gray-500">Created:</span>
                            <span className="ml-2 font-medium">{format(issue.created, 'MMM dd, yyyy')}</span>
                          </div>
                          <div>
                            <span className="text-gray-500">Updated:</span>
                            <span className="ml-2 font-medium">{format(issue.updated, 'MMM dd, yyyy')}</span>
                          </div>
                          {issue.resolutionDate && (
                            <div>
                              <span className="text-gray-500">Resolved:</span>
                              <span className="ml-2 font-medium">{format(issue.resolutionDate, 'MMM dd, yyyy')}</span>
                            </div>
                          )}
                          {issue.cycleTimeHours && (
                            <div>
                              <span className="text-gray-500">Cycle Time:</span>
                              <span className="ml-2 font-medium">{Math.round(issue.cycleTimeHours)}h</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Status Transitions */}
                      {issue.transitions.length > 0 && (
                        <div className="bg-gray-50 rounded-lg p-4">
                          <h4 className="text-sm font-semibold text-gray-700 mb-3">Status Transitions</h4>
                          <div className="space-y-2 max-h-48 overflow-y-auto">
                            {issue.transitions.map((t, idx) => (
                              <div key={idx} className="flex items-center gap-2 text-xs">
                                <span className="text-gray-400">{format(t.timestamp, 'MMM dd, HH:mm')}</span>
                                <span className="px-2 py-1 bg-gray-200 rounded text-gray-700">{t.fromStatus}</span>
                                <span className="text-gray-400">→</span>
                                <span className="px-2 py-1 bg-blue-100 text-blue-700 rounded">{t.toStatus}</span>
                                <span className="text-gray-500">({Math.round(t.durationMs / 3600000)}h)</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Labels & Components */}
                      {(issue.labels.length > 0 || issue.components.length > 0) && (
                        <div className="bg-gray-50 rounded-lg p-4">
                          <h4 className="text-sm font-semibold text-gray-700 mb-3">Labels & Components</h4>
                          <div className="flex flex-wrap gap-2">
                            {issue.labels.map(label => (
                              <Badge key={label} variant="outline" className="text-xs">
                                {label}
                              </Badge>
                            ))}
                            {issue.components.map(comp => (
                              <Badge key={comp} variant="secondary" className="text-xs">
                                {comp}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>

            </div>
          )}
        </div>
      </div>
    </>
  )
}
