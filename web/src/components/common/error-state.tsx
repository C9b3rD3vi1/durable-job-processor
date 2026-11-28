import { TriangleAlert } from 'lucide-react'
import type { ReactElement } from 'react'
import { ApiError } from '@/api/client'
import { Button } from '@/components/ui/button'
import { EmptyState } from './empty-state'

export function ErrorState({
  error,
  onRetry,
  title = 'Unable to load data',
}: {
  error: unknown
  onRetry?: () => void
  title?: string
}): ReactElement {
  const apiError = error instanceof ApiError ? error : null
  const message = apiError?.message ?? (error instanceof Error ? error.message : 'Unknown error')

  return (
    <EmptyState
      icon={<TriangleAlert className="h-6 w-6" aria-hidden="true" />}
      title={title}
      description={
        apiError
          ? `${apiError.code} (${apiError.status}): ${message}`
          : `Request failed: ${message}`
      }
      action={
        onRetry ? (
          <Button variant="outline" size="sm" onClick={onRetry}>
            Retry
          </Button>
        ) : undefined
      }
    />
  )
}
