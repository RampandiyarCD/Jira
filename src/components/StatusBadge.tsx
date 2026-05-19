import { cn } from '@/lib/utils'

type BadgeVariant = 'default' | 'success' | 'warning' | 'danger' | 'info'

interface StatusBadgeProps {
  status: string
  variant?: BadgeVariant
  size?: 'sm' | 'md' | 'lg'
}

const variantStyles: Record<BadgeVariant, string> = {
  default: 'bg-gray-100 text-gray-700 border-gray-200',
  success: 'bg-green-100 text-green-700 border-green-200',
  warning: 'bg-yellow-100 text-yellow-700 border-yellow-200',
  danger: 'bg-red-100 text-red-700 border-red-200',
  info: 'bg-blue-100 text-blue-700 border-blue-200',
}

const sizeStyles = {
  sm: 'text-xs px-1.5 py-0.5',
  md: 'text-xs px-2 py-0.5',
  lg: 'text-sm px-2.5 py-1',
}

export function StatusBadge({ status, variant = 'default', size = 'md' }: StatusBadgeProps) {
  return (
    <span className={cn(
      'inline-flex items-center rounded-full font-medium border',
      variantStyles[variant],
      sizeStyles[size]
    )}>
      {status}
    </span>
  )
}

// Preset status badges
export function RiskBadge({ risk }: { risk: 'Low' | 'Medium' | 'High' | 'Critical' }) {
  const variantMap = {
    Low: 'success',
    Medium: 'warning',
    High: 'danger',
    Critical: 'danger',
  } as const
  return <StatusBadge status={risk} variant={variantMap[risk]} />
}

export function PriorityBadge({ priority }: { priority: string }) {
  const variant = priority === 'Highest' || priority === 'High' ? 'danger' :
                 priority === 'Medium' ? 'warning' : 'default'
  return <StatusBadge status={priority} variant={variant} size="sm" />
}
