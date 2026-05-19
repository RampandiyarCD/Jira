import { useMemo } from 'react'
import { useSettingsStore } from '@/store/settingsStore'
import { useVersions, useBoardAllIssues } from '@/hooks/useJira'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { CardSkeleton } from '@/components/ui/skeleton'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts'
import { CHART_AXIS_TICK, CHART_TOOLTIP_STYLE, CHART_GRID_PROPS } from '@/lib/constants'
import { Package, CheckCircle2, Clock, AlertTriangle } from 'lucide-react'

export function ReleaseTrackingPage() {
  const { selectedProjectKey, selectedBoardId } = useSettingsStore()
  const { data: versions = [], isLoading: loadingVersions } = useVersions(selectedProjectKey)

  // Use board issues instead of JQL (works with restricted permissions)
  const { data: allBoardIssues = [], isLoading: loadingIssues } = useBoardAllIssues(selectedBoardId)
  // Filter to only issues with fixVersion
  const issues = useMemo(() =>
    allBoardIssues.filter((i) => {
      const raw = i.raw as Record<string, unknown>
      const fv = raw.fixVersions as Array<{ name: string }> | undefined
      return fv && fv.length > 0
    }),
    [allBoardIssues]
  )

  const isLoading = loadingVersions || loadingIssues

  // Group issues by fixVersion
  const releaseData = useMemo(() => {
    if (!versions.length) return []

    return versions
      .filter((v) => !v.archived)
      .map((version) => {
        const versionIssues = issues.filter((i) => {
          const raw = i.raw as Record<string, unknown>
          const fv = raw.fixVersions as Array<{ name: string }> | undefined
          return fv?.some((f) => f.name === version.name)
        })

        const total = versionIssues.length
        const done = versionIssues.filter((i) => i.statusCategory === 'Done').length
        const inProgress = versionIssues.filter((i) => i.statusCategory === 'In Progress').length
        const todo = versionIssues.filter((i) => i.statusCategory === 'To Do').length
        const points = versionIssues.reduce((s, i) => s + (i.storyPoints ?? 0), 0)
        const donePoints = versionIssues.filter((i) => i.statusCategory === 'Done').reduce((s, i) => s + (i.storyPoints ?? 0), 0)

        return {
          ...version,
          issues: versionIssues,
          total,
          done,
          inProgress,
          todo,
          points,
          donePoints,
          progress: total > 0 ? (done / total) * 100 : 0,
        }
      })
      .sort((a, b) => {
        // Active releases first, then by date
        if (a.released !== b.released) return a.released ? 1 : -1
        return (b.releaseDate ?? '').localeCompare(a.releaseDate ?? '')
      })
  }, [versions, issues])

  const unreleased = releaseData.filter((r) => !r.released)
  const released = releaseData.filter((r) => r.released)

  if (!selectedProjectKey) {
    return (
      <div className="p-6 text-center text-gray-400 mt-20">
        <Package size={40} className="mx-auto mb-3 opacity-40" />
        <p className="text-lg font-medium">No project selected</p>
        <p className="text-sm mt-1">Go to Settings and select a project to view releases.</p>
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

  const chartData = unreleased.slice(0, 8).map((r) => ({
    name: r.name.length > 15 ? r.name.slice(0, 13) + '…' : r.name,
    done: r.done,
    inProgress: r.inProgress,
    todo: r.todo,
  }))

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Release Tracking</h1>
        <p className="text-gray-500 text-sm">Track fixVersion progress across releases</p>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-5">
            <p className="text-xs text-gray-500 uppercase">Total Releases</p>
            <p className="text-3xl font-bold text-gray-800">{releaseData.length}</p>
            <p className="text-xs text-gray-400">{unreleased.length} unreleased</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-gray-500 uppercase">Released</p>
                <p className="text-3xl font-bold text-green-600">{released.length}</p>
              </div>
              <CheckCircle2 size={18} className="text-green-400" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-gray-500 uppercase">In Progress</p>
                <p className="text-3xl font-bold text-blue-600">{unreleased.length}</p>
              </div>
              <Clock size={18} className="text-blue-400" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-gray-500 uppercase">At Risk</p>
                <p className="text-3xl font-bold text-red-600">
                  {unreleased.filter((r) => r.releaseDate && new Date(r.releaseDate) < new Date() && r.progress < 100).length}
                </p>
              </div>
              <AlertTriangle size={18} className="text-red-400" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Release progress chart */}
      {chartData.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Unreleased Versions — Issue Breakdown</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray={CHART_GRID_PROPS.strokeDasharray} />
                <XAxis dataKey="name" tick={CHART_AXIS_TICK} />
                <YAxis tick={CHART_AXIS_TICK} />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                <Bar dataKey="done" stackId="a" name="Done" fill="#22c55e" radius={[0, 0, 0, 0]} />
                <Bar dataKey="inProgress" stackId="a" name="In Progress" fill="#3b82f6" />
                <Bar dataKey="todo" stackId="a" name="To Do" fill="#94a3b8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      {/* Release cards */}
      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-gray-800">Unreleased</h2>
        {unreleased.length === 0 && (
          <p className="text-gray-400 text-sm">No unreleased versions found.</p>
        )}
        {unreleased.map((release) => (
          <ReleaseCard key={release.id} release={release} />
        ))}

        {released.length > 0 && (
          <>
            <h2 className="text-lg font-semibold text-gray-800 mt-6">Released</h2>
            {released.slice(0, 5).map((release) => (
              <ReleaseCard key={release.id} release={release} />
            ))}
          </>
        )}
      </div>
    </div>
  )
}

function ReleaseCard({ release }: { release: {
  id: string; name: string; released: boolean; releaseDate?: string
  total: number; done: number; inProgress: number; todo: number
  points: number; donePoints: number; progress: number
  description?: string
}}) {
  const isOverdue = release.releaseDate && new Date(release.releaseDate) < new Date() && !release.released && release.progress < 100

  return (
    <Card className={isOverdue ? 'border-red-200' : ''}>
      <CardContent className="pt-4">
        <div className="flex items-start justify-between mb-3">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-semibold text-gray-900">{release.name}</h3>
              <Badge
                variant="secondary"
                className={release.released ? 'bg-green-100 text-green-700' : isOverdue ? 'bg-red-100 text-red-700' : 'bg-blue-100 text-blue-700'}
              >
                {release.released ? 'Released' : isOverdue ? 'Overdue' : 'In Progress'}
              </Badge>
            </div>
            {release.description && <p className="text-xs text-gray-500 mt-0.5">{release.description}</p>}
          </div>
          <div className="text-right text-xs text-gray-500">
            {release.releaseDate && <p>Target: {new Date(release.releaseDate).toLocaleDateString()}</p>}
            <p>{release.points} pts total</p>
          </div>
        </div>

        {/* Progress bar */}
        <div className="w-full bg-gray-100 rounded-full h-2.5 mb-2 overflow-hidden flex">
          <div className="h-full bg-green-500" style={{ width: `${release.total ? (release.done / release.total) * 100 : 0}%` }} />
          <div className="h-full bg-blue-500" style={{ width: `${release.total ? (release.inProgress / release.total) * 100 : 0}%` }} />
        </div>

        <div className="flex items-center gap-4 text-xs text-gray-500">
          <span>{Math.round(release.progress)}% complete</span>
          <span className="text-green-600">{release.done} done</span>
          <span className="text-blue-600">{release.inProgress} in progress</span>
          <span className="text-gray-400">{release.todo} to do</span>
          <span className="ml-auto font-medium">{release.total} total issues</span>
        </div>
      </CardContent>
    </Card>
  )
}
