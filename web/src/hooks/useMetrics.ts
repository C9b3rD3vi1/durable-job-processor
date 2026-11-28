import { useQuery } from '@tanstack/react-query'
import { fetchMetricsSources } from '@/api/metrics'
import { OPERATIONAL_REFRESH_MS } from '@/lib/constants'
import { useOperationalRefreshInterval } from './polling'
import { queryKeys } from './queryKeys'

export function useMetricsSources() {
  const refresh = useOperationalRefreshInterval(OPERATIONAL_REFRESH_MS)
  return useQuery({
    queryKey: queryKeys.metrics.sources,
    queryFn: ({ signal }) => fetchMetricsSources(signal),
    refetchInterval: refresh,
  })
}
