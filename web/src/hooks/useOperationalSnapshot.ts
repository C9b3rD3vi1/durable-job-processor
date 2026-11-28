import { useMemo } from 'react'
import type { MetricsSources } from '@/api/metrics'
import { maxSamples, parsePrometheusText, sumSamples, type ParsedMetrics } from '@/lib/prometheus'

export interface OperationalSnapshot {
  queueDepth: number | null
  oldestDueSeconds: number | null
  activeHandlers: number | null
  heartbeatFailures: number | null
  expiredLeases: number | null
  dbPoolInUse: number | null
  dbPoolIdle: number | null
  dbPoolWaitCount: number | null
  dbPoolMaxConns: number | null
}

function sumAcross(parsed: ParsedMetrics[], name: string): number | null {
  const values = parsed
    .map((metrics) => sumSamples(metrics, name))
    .filter((value): value is number => value !== null)
  return values.length === 0 ? null : values.reduce((total, value) => total + value, 0)
}

function maxAcross(parsed: ParsedMetrics[], name: string): number | null {
  const values = parsed
    .map((metrics) => maxSamples(metrics, name))
    .filter((value): value is number => value !== null)
  return values.length === 0
    ? null
    : values.reduce((max, value) => Math.max(max, value), Number.NEGATIVE_INFINITY)
}

export function useOperationalSnapshot(sources: MetricsSources | undefined): OperationalSnapshot {
  return useMemo(() => {
    const api = parsePrometheusText(sources?.api.text ?? '')
    const worker = parsePrometheusText(sources?.worker.text ?? '')
    const all = [api, worker]

    return {
      // Queue gauges are shared by every worker and must not be summed.
      queueDepth: maxSamples(worker, 'jobs_queue_depth'),
      oldestDueSeconds: maxSamples(worker, 'jobs_oldest_due_seconds'),
      activeHandlers: sumAcross(all, 'worker_active_count'),
      heartbeatFailures: sumAcross(all, 'worker_heartbeat_failures_total'),
      expiredLeases: sumAcross(all, 'worker_expired_leases_total'),
      dbPoolInUse: sumAcross(all, 'db_pool_in_use'),
      dbPoolIdle: sumAcross(all, 'db_pool_idle'),
      dbPoolWaitCount: sumAcross(all, 'db_pool_wait_count'),
      // Each process publishes its own configured connection cap. Duplicated
      // values across targets describe the same cap, so take the maximum.
      dbPoolMaxConns: maxAcross(all, 'db_pool_max_conns'),
    }
  }, [sources])
}
