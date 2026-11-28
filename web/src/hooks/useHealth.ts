import { useQuery } from '@tanstack/react-query'
import { getLiveness, getReadiness } from '@/api/health'
import { HEALTH_REFRESH_MS } from '@/lib/constants'
import { useOperationalRefreshInterval } from './polling'
import { queryKeys } from './queryKeys'

export function useLiveness() {
  const refresh = useOperationalRefreshInterval(HEALTH_REFRESH_MS)
  return useQuery({
    queryKey: queryKeys.health.live,
    queryFn: ({ signal }) => getLiveness(signal).then((response) => response.data),
    refetchInterval: refresh,
  })
}

export function useReadiness() {
  const refresh = useOperationalRefreshInterval(HEALTH_REFRESH_MS)
  return useQuery({
    queryKey: queryKeys.health.ready,
    queryFn: ({ signal }) => getReadiness(signal).then((response) => response.data),
    refetchInterval: refresh,
  })
}
