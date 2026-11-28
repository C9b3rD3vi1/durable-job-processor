import { useQuery } from '@tanstack/react-query'
import { getJob, listJobs } from '@/api/jobs'
import type { ListJobsParams } from '@/api/types'
import { OPERATIONAL_REFRESH_MS } from '@/lib/constants'
import { useOperationalRefreshInterval } from './polling'
import { queryKeys } from './queryKeys'

export function useJobs(params: ListJobsParams) {
  const refresh = useOperationalRefreshInterval(OPERATIONAL_REFRESH_MS)
  return useQuery({
    queryKey: queryKeys.jobs.list(params),
    queryFn: ({ signal }) => listJobs(params, signal).then((response) => response.data),
    refetchInterval: refresh,
  })
}

export function useJob(id: string | undefined) {
  const refresh = useOperationalRefreshInterval(OPERATIONAL_REFRESH_MS)
  return useQuery({
    queryKey: queryKeys.jobs.detail(id ?? 'missing'),
    queryFn: ({ signal }) => {
      if (!id) {
        throw new TypeError('job id is required')
      }
      return getJob(id, signal).then((response) => response.data)
    },
    enabled: Boolean(id),
    refetchInterval: refresh,
  })
}
