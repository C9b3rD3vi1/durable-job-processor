import type { ListJobsParams } from '@/api/types'

function stable(value: unknown): string {
  return JSON.stringify(value ?? {})
}

export const queryKeys = {
  health: {
    live: ['health', 'live'] as const,
    ready: ['health', 'ready'] as const,
  },
  jobs: {
    all: ['jobs'] as const,
    list: (params: ListJobsParams) => ['jobs', 'list', stable(params)] as const,
    detail: (id: string) => ['jobs', 'detail', id] as const,
  },
  metrics: {
    sources: ['metrics', 'sources'] as const,
  },
  overview: ['overview', 'snapshot'] as const,
}
