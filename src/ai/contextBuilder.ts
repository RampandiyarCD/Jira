import type { JiraIssue, Sprint, SprintMetrics, Epic, EpicMetrics, TeamMemberMetrics } from '@/models'
import { format } from 'date-fns'

const MAX_ISSUES_IN_CONTEXT = 50

function truncate(arr: unknown[], max: number) {
  return arr.slice(0, max)
}

// ─── Sprint Context ───────────────────────────────────────────────────────────

export function buildSprintContext(
  sprint: Sprint,
  issues: JiraIssue[],
  metrics: SprintMetrics
): string {
  const completed = issues.filter((i) => i.statusCategory === 'Done')
  const blockedCount = issues.filter((i) => i.blockers.length > 0).length
  const spillover = issues.filter((i) => i.isSpillover)

  const issueList = (truncate(issues, MAX_ISSUES_IN_CONTEXT) as JiraIssue[])
    .map(
      (i) =>
        `- [${i.key}] ${i.summary} | Status: ${i.status} | Points: ${i.storyPoints ?? '?'} | Assignee: ${i.assignee?.displayName ?? 'Unassigned'}`
    )
    .join('\n')

  return `SPRINT ANALYSIS CONTEXT
========================
Sprint: ${sprint.name}
State: ${sprint.state}
Start: ${sprint.startDate ? format(sprint.startDate, 'MMM d, yyyy') : 'N/A'}
End: ${sprint.endDate ? format(sprint.endDate, 'MMM d, yyyy') : 'N/A'}
Goal: ${sprint.goal ?? 'No goal set'}

METRICS:
- Planned Points: ${metrics.plannedPoints}
- Completed Points: ${metrics.completedPoints}
- Completion Rate: ${Math.round(metrics.completionRate * 100)}%
- Spillover Rate: ${Math.round(metrics.spilloverRate * 100)}%
- Scope Creep: ${Math.round(metrics.scopeCreepPercent * 100)}%
- Blocker Count: ${metrics.blockerCount}
- Avg Cycle Time: ${metrics.avgCycleTimeHours ? `${Math.round(metrics.avgCycleTimeHours)}h` : 'N/A'}

SUMMARY:
- Total Issues: ${issues.length}
- Completed: ${completed.length}
- Blocked: ${blockedCount}
- Spillover Issues: ${spillover.length}

ISSUES (up to ${MAX_ISSUES_IN_CONTEXT}):
${issueList || 'No issues'}
`
}

// ─── Epic Context ─────────────────────────────────────────────────────────────

export function buildEpicContext(epic: Epic, issues: JiraIssue[], metrics: EpicMetrics): string {
  const incomplete = issues.filter((i) => i.statusCategory !== 'Done')

  const issueList = (truncate(incomplete, MAX_ISSUES_IN_CONTEXT) as JiraIssue[])
    .map(
      (i) =>
        `- [${i.key}] ${i.summary} | Status: ${i.status} | Points: ${i.storyPoints ?? '?'} | Age: ${Math.round((Date.now() - i.created.getTime()) / 86400000)}d`
    )
    .join('\n')

  return `EPIC ANALYSIS CONTEXT
=====================
Epic: ${epic.name} (${epic.key})
Status: ${epic.status}

METRICS:
- Total Issues: ${metrics.totalIssues}
- Completed: ${metrics.completedIssues} (${Math.round(metrics.completionPercent)}%)
- Total Story Points: ${metrics.totalPoints}
- Completed Points: ${metrics.completedPoints}
- Health Score: ${metrics.healthScore}/100
- Delivery Risk: ${metrics.deliveryRisk}
- Completion Confidence: ${metrics.completionConfidence}%
- Avg Issue Age: ${Math.round(metrics.avgAgeDays)} days
- Blockers: ${metrics.blockerCount}
- Estimated Completion: ${metrics.estimatedCompletionDate ? format(metrics.estimatedCompletionDate, 'MMM d, yyyy') : 'Unknown'}

INCOMPLETE ISSUES (up to ${MAX_ISSUES_IN_CONTEXT}):
${issueList || 'None'}
`
}

// ─── Team Context ─────────────────────────────────────────────────────────────

export function buildTeamContext(
  members: TeamMemberMetrics[],
  issues: JiraIssue[]
): string {
  const memberList = members
    .map(
      (m) =>
        `- ${m.user.displayName}: ${m.assignedIssues} assigned, ${m.completedIssues} done, ${m.totalPoints}pts, utilization: ${Math.round(m.utilization * 100)}%, context-switching: ${m.contextSwitchingScore.toFixed(1)}/10`
    )
    .join('\n')

  const unassigned = issues.filter((i) => !i.assignee).length

  return `TEAM ANALYSIS CONTEXT
=====================
Total Issues: ${issues.length}
Unassigned Issues: ${unassigned}
Team Size: ${members.length}

MEMBER WORKLOADS:
${memberList || 'No data'}
`
}

// ─── General/Summary Context ─────────────────────────────────────────────────

export function buildSummaryContext(
  issues: JiraIssue[],
  sprintMetrics: SprintMetrics[],
  epicMetrics: EpicMetrics[]
): string {
  const recentSprints = sprintMetrics.slice(-5)
  const avgVelocity =
    recentSprints.length > 0
      ? recentSprints.reduce((acc, sm) => acc + sm.completedPoints, 0) / recentSprints.length
      : 0

  const highRiskEpics = epicMetrics.filter(
    (em) => em.deliveryRisk === 'High' || em.deliveryRisk === 'Critical'
  )

  const blockers = issues.filter((i) => i.blockers.length > 0)

  return `EXECUTIVE SUMMARY CONTEXT
=========================
Total Issues Analyzed: ${issues.length}
Average Velocity (last ${recentSprints.length} sprints): ${Math.round(avgVelocity)} pts/sprint
High-Risk Epics: ${highRiskEpics.length}
Blocked Issues: ${blockers.length}
Sprint Count: ${sprintMetrics.length}
Epic Count: ${epicMetrics.length}

HIGH-RISK EPICS:
${highRiskEpics.map((em) => `- ${em.epic.name}: ${em.deliveryRisk} risk, ${Math.round(em.completionPercent)}% done`).join('\n') || 'None'}
`
}
