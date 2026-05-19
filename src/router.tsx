import { Routes, Route, Navigate } from 'react-router-dom'
import { Sidebar } from '@/components/Sidebar'
import { GlobalFilters } from '@/components/GlobalFilters'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { ExecutiveDashboard } from '@/dashboards/ExecutiveDashboard'
import { SprintAnalyticsPage } from '@/pages/SprintAnalyticsPage'
import { EpicsPage } from '@/pages/EpicsPage'
import { EpicDetailPage } from '@/pages/EpicDetailPage'
import { TeamPage } from '@/pages/TeamPage'
import { FlowPage } from '@/pages/FlowPage'
import { AIInsightsPage } from '@/pages/AIInsightsPage'
import { SettingsPage } from '@/pages/SettingsPage'
import { BoardOverviewPage } from '@/pages/BoardOverviewPage'
import { SprintComparisonPage } from '@/pages/SprintComparisonPage'
import { DefectAnalyticsPage } from '@/pages/DefectAnalyticsPage'
import { AgingReportPage } from '@/pages/AgingReportPage'
import { TrendsPage } from '@/pages/TrendsPage'
import { CustomJQLPage } from '@/pages/CustomJQLPage'
import { WorklogPage } from '@/pages/WorklogPage'
import { ReleaseTrackingPage } from '@/pages/ReleaseTrackingPage'


export function AppRouter() {
  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      <Sidebar />
      <div className="flex-1 flex flex-col overflow-hidden">
        <GlobalFilters />
        <main className="flex-1 overflow-y-auto">
          <ErrorBoundary>
            <Routes>
              <Route path="/" element={<ExecutiveDashboard />} />
              <Route path="/board" element={<BoardOverviewPage />} />
              <Route path="/sprints" element={<SprintAnalyticsPage />} />
              <Route path="/compare" element={<SprintComparisonPage />} />
              <Route path="/epics" element={<EpicsPage />} />
              <Route path="/epics/:epicKey" element={<EpicDetailPage />} />
              <Route path="/team" element={<TeamPage />} />
              <Route path="/flow" element={<FlowPage />} />
              <Route path="/trends" element={<TrendsPage />} />
              <Route path="/defects" element={<DefectAnalyticsPage />} />
              <Route path="/aging" element={<AgingReportPage />} />
              <Route path="/worklog" element={<WorklogPage />} />
              <Route path="/releases" element={<ReleaseTrackingPage />} />
              <Route path="/jql" element={<CustomJQLPage />} />
              <Route path="/ai" element={<AIInsightsPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </ErrorBoundary>
        </main>
      </div>
    </div>
  )
}
