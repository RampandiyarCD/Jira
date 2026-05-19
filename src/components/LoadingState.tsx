import { CardSkeleton } from '@/components/ui/skeleton'

interface LoadingStateProps {
  count?: number
  layout?: 'grid' | 'stack'
}

export function LoadingState({ count = 4, layout = 'grid' }: LoadingStateProps) {
  const className = layout === 'grid' 
    ? 'p-6 grid grid-cols-1 lg:grid-cols-2 gap-4'
    : 'p-6 space-y-4'

  return (
    <div className={className}>
      {Array.from({ length: count }).map((_, i) => (
        <CardSkeleton key={i} />
      ))}
    </div>
  )
}
