import { renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { MetricsSourceResult, MetricsSources } from '@/api/metrics'
import { useThroughputSeries } from './useThroughput'

function exposition(metric: string, value: number): string {
  return `# TYPE ${metric} counter\n${metric} ${value}\n`
}

function sourceFor(metric: string, value: number | null): MetricsSourceResult {
  return value === null
    ? { ok: false, text: '', error: 'target unavailable' }
    : { ok: true, text: exposition(metric, value), error: null }
}

function source(value: number | null): MetricsSourceResult {
  return sourceFor('jobs_submitted_total', value)
}

function sources(api: number | null, worker: number | null): MetricsSources {
  return { api: source(api), worker: source(worker) }
}

function splitSources(apiSubmitted: number, workerCompleted: number): MetricsSources {
  return {
    api: sourceFor('jobs_submitted_total', apiSubmitted),
    worker: sourceFor('jobs_completed_total', workerCompleted),
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('useThroughputSeries', () => {
  it('rebaselines after a failed target recovers instead of recording a spike', () => {
    const { result, rerender } = renderHook(
      ({ sources: nextSources, updatedAt }) => useThroughputSeries(nextSources, updatedAt),
      { initialProps: { sources: sources(1, 10), updatedAt: 1 } },
    )

    rerender({ sources: sources(null, 11), updatedAt: 2 })
    rerender({ sources: sources(20, 12), updatedAt: 3 })

    expect(result.current).toHaveLength(0)

    rerender({ sources: sources(21, 13), updatedAt: 4 })

    expect(result.current).toHaveLength(1)
    expect(result.current[0].submitted).toBe(2)
    expect(result.current[0].completed).toBe(0)
  })

  it('treats a counter reset as an unknown delta and rebaselines', () => {
    const { result, rerender } = renderHook(
      ({ sources: nextSources, updatedAt }) => useThroughputSeries(nextSources, updatedAt),
      { initialProps: { sources: sources(10, 0), updatedAt: 1 } },
    )

    rerender({ sources: sources(2, 0), updatedAt: 2 })
    expect(result.current).toHaveLength(0)

    rerender({ sources: sources(3, 0), updatedAt: 3 })
    expect(result.current).toHaveLength(1)
    expect(result.current[0].submitted).toBe(1)
  })

  it('computes deltas when each counter is exported by only one target', () => {
    const { result, rerender } = renderHook(
      ({ sources: nextSources, updatedAt }) => useThroughputSeries(nextSources, updatedAt),
      { initialProps: { sources: splitSources(1, 2), updatedAt: 1 } },
    )

    rerender({ sources: splitSources(4, 7), updatedAt: 2 })

    expect(result.current).toHaveLength(1)
    expect(result.current[0].submitted).toBe(3)
    expect(result.current[0].completed).toBe(5)
    expect(result.current[0].failed).toBe(0)
    expect(result.current[0].cancelled).toBe(0)
  })
})
