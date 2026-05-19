// TypeScript models for the Jira Intelligence Dashboard

export interface JiraUser {
  accountId: string
  displayName: string
  emailAddress?: string
  avatarUrls?: Record<string, string>
  active: boolean
}

export interface ChangelogEntry {
  id: string
  created: string
  author: JiraUser
  items: ChangelogItem[]
}

export interface ChangelogItem {
  field: string
  fieldtype: string
  from: string | null
  fromString: string | null
  to: string | null
  toString: string | null
}

export interface StatusTransition {
  fromStatus: string
  toStatus: string
  timestamp: Date
  durationMs: number
}

export interface JiraIssue {
  id: string
  key: string
  summary: string
  issueType: string
  status: string
  statusCategory: 'To Do' | 'In Progress' | 'Done'
  priority: string
  assignee: JiraUser | null
  reporter: JiraUser | null
  created: Date
  updated: Date
  resolutionDate: Date | null
  storyPoints: number | null
  epicKey: string | null
  epicName: string | null
  parentKey: string | null
  sprintIds: number[]
  labels: string[]
  components: string[]
  blockers: string[]
  changelog: ChangelogEntry[]
  transitions: StatusTransition[]
  cycleTimeHours: number | null
  leadTimeHours: number | null
  blockedDurationHours: number
  isSpillover: boolean
  spilloverCount: number
  reopenCount: number
  raw: Record<string, unknown>
}

export interface Sprint {
  id: number
  name: string
  state: 'active' | 'closed' | 'future'
  startDate: Date | null
  endDate: Date | null
  completeDate: Date | null
  boardId: number
  goal?: string
}

export interface Epic {
  id: string
  key: string
  name: string
  summary: string
  status: string
  done: boolean
  color?: string
}

export interface Board {
  id: number
  name: string
  type: 'scrum' | 'kanban' | 'simple'
  projectKey: string
  projectId: number
}

export interface Project {
  id: string
  key: string
  name: string
  projectTypeKey: string
  avatarUrls?: Record<string, string>
}

export interface SprintMetrics {
  sprint: Sprint
  plannedPoints: number
  completedPoints: number
  spilloverPoints: number
  addedPoints: number
  completionRate: number
  spilloverRate: number
  scopeCreepPercent: number
  issueCount: number
  completedCount: number
  blockerCount: number
  avgCycleTimeHours: number | null
}

export interface EpicMetrics {
  epic: Epic
  totalIssues: number
  completedIssues: number
  totalPoints: number
  completedPoints: number
  completionPercent: number
  healthScore: number
  deliveryRisk: 'Low' | 'Medium' | 'High' | 'Critical'
  completionConfidence: number
  avgAgeDays: number
  blockerCount: number
  estimatedCompletionDate: Date | null
}

export interface TeamMemberMetrics {
  user: JiraUser
  assignedIssues: number
  completedIssues: number
  inProgressIssues: number
  totalPoints: number
  completedPoints: number
  utilization: number
  avgCycleTimeHours: number | null
  contextSwitchingScore: number
  throughput: number
}

export interface FlowMetrics {
  avgCycleTimeHours: number
  medianCycleTimeHours: number
  p85CycleTimeHours: number
  avgLeadTimeHours: number
  flowEfficiency: number
  throughputPerWeek: number
  timeInStatusHours: Record<string, number>
}

// ─── Zephyr Scale Models ──────────────────────────────────────────────────────

export interface ZephyrExecutionStatus {
  id: string
  name: string
  color: string
  description?: string
}

export interface ZephyrTestCase {
  id: string
  key: string
  name: string
  status: string
  priority: string
  labels: string[]
  issueLinks: string[]
  folder?: string
  createdOn: string
  updatedOn: string
}

export interface ZephyrTestExecution {
  id: string
  key: string
  testCaseKey: string
  testCaseName?: string
  status: ZephyrExecutionStatus
  environment?: { id: string; name: string }
  testCycleKey: string
  testCycleName?: string
  actualEndDate?: string
  executedBy?: { accountId: string; displayName: string }
  issueKey: string
  comment?: string
}

export interface ZephyrTestCycle {
  id: string
  key: string
  name: string
  status: string
  description?: string
  plannedStartDate?: string
  plannedEndDate?: string
}

export interface ZephyrTestStats {
  issueKey: string
  total: number
  passed: number
  failed: number
  blocked: number
  notExecuted: number
  inProgress: number
  passRate: number
  executions: ZephyrTestExecution[]
}

// ─── Deployment Pipeline Models ───────────────────────────────────────────────

export type DeploymentStageStatus = 'success' | 'failed' | 'in_progress' | 'pending' | 'skipped'

export interface DeploymentStage {
  name: string
  label: string
  status: DeploymentStageStatus
  environment: string
  updatedAt?: string
  details?: string
  url?: string
}

export interface PipelineStatus {
  issueKey: string
  stages: DeploymentStage[]
  overallStatus: 'green' | 'yellow' | 'red' | 'unknown'
  lastUpdated?: string
  pipelineUrl?: string
}

// ─── Issue Link Models ────────────────────────────────────────────────────────

export interface IssueLinkRef {
  type: string
  direction: 'inward' | 'outward'
  issueKey: string
  issueSummary: string
  issueStatus: string
  issueType: string
  priority: string
}

// ─── Story Execution Data ─────────────────────────────────────────────────────

export interface StoryExecutionData {
  story: JiraIssue
  devCards: JiraIssue[]
  testCards: JiraIssue[]
  devopsCards: JiraIssue[]
  otherSubtasks: JiraIssue[]
  linkedIssues: IssueLinkRef[]
  blockers: IssueLinkRef[]
  isBlocking: IssueLinkRef[]
  testStats: ZephyrTestStats | null
  pipeline: PipelineStatus | null
}
