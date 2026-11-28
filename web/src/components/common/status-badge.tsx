import type { JobStatus } from '@/api/types'
import { Badge } from '@/components/ui/badge'
import { STATUS_BADGE_CLASSES, STATUS_LABELS } from '@/lib/status'
import { cn } from '@/lib/utils'

export function StatusBadge({ status, className }: { status: JobStatus; className?: string }) {
  return (
    <Badge variant="outline" className={cn(STATUS_BADGE_CLASSES[status], className)}>
      <span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
      {STATUS_LABELS[status]}
    </Badge>
  )
}
