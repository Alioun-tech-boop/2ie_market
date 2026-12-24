import { cn } from '../../lib/cn'

export function Logo({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex items-center text-xl font-black tracking-tight text-blue-800', className)} aria-label="Studify">
      {compact ? 'S' : 'Studify'}
    </span>
  )
}
