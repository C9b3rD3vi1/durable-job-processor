import { RefreshCw } from 'lucide-react'
import type { ReactElement } from 'react'
import { Button } from '@/components/ui/button'
import { formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'

export function RefreshBadge({
  isFetching,
  lastSynced,
  onRefresh,
}: {
  isFetching: boolean
  lastSynced?: string
  onRefresh?: () => void
}): ReactElement {
  return (
    <span className="inline-flex items-center gap-2">
      <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
        <RefreshCw className={cn('h-3.5 w-3.5', isFetching && 'animate-spin')} aria-hidden="true" />
        {isFetching
          ? 'Refreshing'
          : lastSynced
            ? `Synced ${formatDateTime(lastSynced)}`
            : 'Waiting'}
      </span>
      {onRefresh ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label="Refresh data"
          onClick={onRefresh}
          disabled={isFetching}
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Refresh
        </Button>
      ) : null}
    </span>
  )
}
