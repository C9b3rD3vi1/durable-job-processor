import { useEffect, useRef, useState } from 'react'
import type { MetricsSourceResult, MetricsSources } from '@/api/metrics'
import { THROUGHPUT_WINDOW_SIZE } from '@/lib/constants'
import { counterDelta, parsePrometheusText, sumSamples } from '@/lib/prometheus'

export interface ThroughputPoint {
  time: string
  submitted: number | null
  completed: number | null
  failed: number | null
  dead: number | null
  replayed: number | null
  cancelled: number | null
}

const COUNTERS = {
  submitted: 'jobs_submitted_total',
  completed: 'jobs_completed_total',
  failed: 'jobs_failed_total',
  dead: 'jobs_dead_lettered_total',
  replayed: 'jobs_replayed_total',
  cancelled: 'jobs_cancelled_total',
} as const

type CounterKey = keyof typeof COUNTERS
type CounterSnapshot = Record<CounterKey, number | null>
type SourceKey = 'api' | 'worker'
type SourceSnapshots = Record<SourceKey, CounterSnapshot | null>
const SOURCE_KEYS: readonly SourceKey[] = ['api', 'worker']

function emptySnapshot(): CounterSnapshot {
  return {
    submitted: null,
    completed: null,
    failed: null,
    dead: null,
    replayed: null,
    cancelled: null,
  }
}

function snapshotFromResult(result: MetricsSourceResult | undefined): CounterSnapshot | null {
  if (!result?.ok) return null
  const parsed = parsePrometheusText(result.text)
  const snapshot = emptySnapshot()
  for (const key of Object.keys(COUNTERS) as CounterKey[]) {
    // The API and worker registries are separate. A counter exported by one
    // process has no samples in the other; that is a real zero, not a missing
    // interval. An unreachable target is still represented by a null snapshot.
    snapshot[key] = sumSamples(parsed, COUNTERS[key]) ?? 0
  }
  return snapshot
}

function deltaForCounter(
  current: SourceSnapshots,
  baseline: SourceSnapshots | null,
  key: CounterKey,
): number | null {
  if (!baseline) return null
  let total = 0
  for (const source of SOURCE_KEYS) {
    const currentSource = current[source]
    const previousSource = baseline[source]
    if (!currentSource || !previousSource) return null
    const delta = counterDelta(currentSource[key], previousSource[key])
    if (delta === null) return null
    total += delta
  }
  return total
}

export function useThroughputSeries(sources: MetricsSources | undefined, updatedAt: number) {
  const [series, setSeries] = useState<ThroughputPoint[]>([])
  const previous = useRef<SourceSnapshots | null>(null)
  const handledUpdate = useRef<number | null>(null)

  useEffect(() => {
    if (!sources || !updatedAt || handledUpdate.current === updatedAt) {
      return
    }
    handledUpdate.current = updatedAt

    const current: SourceSnapshots = {
      api: snapshotFromResult(sources.api),
      worker: snapshotFromResult(sources.worker),
    }
    const baseline = previous.current
    previous.current = current
    if (!baseline) {
      return
    }

    const point: ThroughputPoint = {
      time: new Date(updatedAt).toISOString(),
      submitted: deltaForCounter(current, baseline, 'submitted'),
      completed: deltaForCounter(current, baseline, 'completed'),
      failed: deltaForCounter(current, baseline, 'failed'),
      dead: deltaForCounter(current, baseline, 'dead'),
      replayed: deltaForCounter(current, baseline, 'replayed'),
      cancelled: deltaForCounter(current, baseline, 'cancelled'),
    }

    // Any unknown delta invalidates the whole interval. This keeps a counter
    // reset or a target gap from leaving a partially populated point that
    // would look like a real drop to zero on the chart.
    const keys = Object.keys(COUNTERS) as CounterKey[]
    if (keys.some((key) => point[key] === null)) {
      return
    }

    setSeries((existing) => [...existing, point].slice(-THROUGHPUT_WINDOW_SIZE))
  }, [sources, updatedAt])

  return series
}
