import { useQuery } from '@tanstack/react-query'
import { listJobs } from '@/api/jobs'
import { JOB_STATUSES, type Job, type JobStatus } from '@/api/types'
import { OPERATIONAL_REFRESH_MS, OVERVIEW_STATUS_PAGE_SIZE } from '@/lib/constants'
import { useOperationalRefreshInterval } from './polling'
import { queryKeys } from './queryKeys'

export interface StatusCount {
  count: number
  partial: boolean
}

export interface OverviewStats {
  counts: Record<JobStatus, StatusCount>
  recentJobs: Job[]
  sampledAt: string
}

async function countStatus(status: JobStatus, signal?: AbortSignal): Promise<StatusCount> {
  const { data } = await listJobs({ status, limit: OVERVIEW_STATUS_PAGE_SIZE }, signal)
  return {
    count: data.jobs.length,
    partial: Boolean(data.next_cursor),
  }
}

export async function buildOverviewStats(signal?: AbortSignal): Promise<OverviewStats> {
  const counts = {} as Record<JobStatus, StatusCount>
  // One bounded page per status plus one recent page: seven real list calls per refresh.
  for (const status of JOB_STATUSES) {
    counts[status] = await countStatus(status, signal)
  }
  const recent = await listJobs({ limit: 8 }, signal)
  return {
    counts,
    recentJobs: recent.data.jobs,
    sampledAt: new Date().toISOString(),
  }
}

export function useOverviewStats() {
  const refresh = useOperationalRefreshInterval(OPERATIONAL_REFRESH_MS)
  return useQuery({
    queryKey: queryKeys.overview,
    queryFn: ({ signal }) => buildOverviewStats(signal),
    refetchInterval: refresh,
  })
}
