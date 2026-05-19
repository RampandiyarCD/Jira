import { cn } from '@/lib/utils'

interface ProgressBarProps {
  value: number
  max?: number
  showLabel?: boolean
  size?: 'sm' | 'md' | 'lg'
  color?: 'blue' | 'green' | 'orange' | 'red'
  className?: string
}

export function ProgressBar({ 
  value, 
  max = 100, 
  showLabel = true, 
  size = 'md',
  color = 'blue',
  className 
}: ProgressBarProps) {
  const percentage = Math.min(Math.round((value / max) * 100), 100)
  
  const heightClass = {
    sm: 'h-1',
    md: 'h-1.5',
    lg: 'h-2'
  }[size]

  const colorClass = {
    blue: 'bg-blue-500',
    green: 'bg-green-500',
    orange: 'bg-orange-500',
    red: 'bg-red-500'
  }[color]

  return (
    <div className={cn('flex items-center gap-2', className)}>
      <div className={cn('flex-1 bg-gray-100 rounded-full', heightClass)}>
        <div 
          className={cn('rounded-full transition-all', heightClass, colorClass)}
          style={{ width: `${percentage}%` }}
        />
      </div>
      {showLabel && <span className="text-xs font-medium text-gray-700 min-w-10 text-right">{percentage}%</span>}
    </div>
  )
}
