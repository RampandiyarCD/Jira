import { NavLink } from 'react-router-dom'
import {
  LayoutDashboard,
  Zap,
  Map,
  Users,
  Activity,
  Brain,
  Settings,
  ChevronLeft,
  ChevronRight,
  Layers,
  GitCompare,
  Bug,
  Clock,
  TrendingUp,
  Search,
  Timer,
  Package,
} from 'lucide-react'
import { useState } from 'react'
import { cn } from '@/lib/utils'
import { useSettingsStore } from '@/store/settingsStore'

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, exact: true },
  { to: '/board', label: 'Board Overview', icon: Layers },
  { to: '/sprints', label: 'Sprint Analytics', icon: Zap },
  { to: '/compare', label: 'Sprint Compare', icon: GitCompare },
  { to: '/epics', label: 'Epic Intelligence', icon: Map },
  { to: '/team', label: 'Team Analytics', icon: Users },
  { to: '/flow', label: 'Flow Metrics', icon: Activity },
  { to: '/trends', label: 'Trends & CFD', icon: TrendingUp },
  { to: '/defects', label: 'Defect Analytics', icon: Bug },
  { to: '/aging', label: 'Aging & SLA', icon: Clock },
  { to: '/worklog', label: 'Time Tracking', icon: Timer },
  { to: '/releases', label: 'Releases', icon: Package },
  { to: '/jql', label: 'Custom JQL', icon: Search },
  { to: '/ai', label: 'AI Insights', icon: Brain },
]

export function Sidebar() {
  const [collapsed, setCollapsed] = useState(false)
  const { isConnected, selectedProjectKey } = useSettingsStore()

  return (
    <aside
      className={cn(
        'flex flex-col h-screen bg-slate-900 text-white transition-all duration-300 relative shrink-0',
        collapsed ? 'w-16' : 'w-56'
      )}
    >
      {/* Logo */}
      <div className="flex items-center gap-3 px-4 py-5 border-b border-slate-700">
        <div className="shrink-0 w-8 h-8 rounded-lg bg-blue-500 flex items-center justify-center">
          <LayoutDashboard size={16} className="text-white" />
        </div>
        {!collapsed && (
          <div>
            <p className="text-sm font-bold leading-tight">Jira Intelligence</p>
            <p className="text-xs text-slate-400 leading-tight truncate max-w-32">
              {selectedProjectKey || 'No project'}
            </p>
          </div>
        )}
      </div>

      {/* Connection status */}
      {!collapsed && (
        <div className="px-4 py-2 border-b border-slate-700">
          <div className="flex items-center gap-2">
            <div
              className={cn(
                'w-2 h-2 rounded-full shrink-0',
                isConnected ? 'bg-green-400' : 'bg-red-400'
              )}
            />
            <span className="text-xs text-slate-400">
              {isConnected ? 'Connected' : 'Not connected'}
            </span>
          </div>
        </div>
      )}

      {/* Navigation */}
      <nav className="flex-1 py-4 overflow-y-auto">
        <ul className="space-y-1 px-2">
          {navItems.map(({ to, label, icon: Icon, exact }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={exact}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors',
                    isActive
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  )
                }
                title={collapsed ? label : undefined}
              >
                <Icon size={18} className="shrink-0" />
                {!collapsed && <span className="truncate">{label}</span>}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      {/* Settings */}
      <div className="px-2 py-3 border-t border-slate-700">
        <NavLink
          to="/settings"
          className={({ isActive }) =>
            cn(
              'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors',
              isActive
                ? 'bg-blue-600 text-white'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            )
          }
          title={collapsed ? 'Settings' : undefined}
        >
          <Settings size={18} className="shrink-0" />
          {!collapsed && <span>Settings</span>}
        </NavLink>
      </div>

      {/* Collapse toggle */}
      <button
        onClick={() => setCollapsed(!collapsed)}
        className="absolute -right-3 top-20 w-6 h-6 rounded-full bg-slate-700 border border-slate-600 flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-600 transition-colors"
      >
        {collapsed ? <ChevronRight size={12} /> : <ChevronLeft size={12} />}
      </button>
    </aside>
  )
}
