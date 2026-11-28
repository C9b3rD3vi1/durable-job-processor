import { describe, expect, it } from 'vitest'
import {
  buildMetricCatalog,
  counterDelta,
  formatMetricLabels,
  maxSamples,
  parsePrometheusText,
  sumSamples,
} from './prometheus'

const text = `
# HELP jobs_queue_depth Current queued jobs
# TYPE jobs_queue_depth gauge
jobs_queue_depth 12 1700000000000
jobs_queue_depth 7
# HELP worker_expired_leases_total Expired leases
# TYPE worker_expired_leases_total counter
worker_expired_leases_total{outcome="requeued"} 4
worker_expired_leases_total{outcome="dead"} 2
worker_heartbeat_failures_total +Inf
`

const histogramText = `
# HELP job_execution_duration_seconds Handler execution duration in seconds.
# TYPE job_execution_duration_seconds histogram
job_execution_duration_seconds_bucket{job_type="report.generate",le="0.025"} 1
job_execution_duration_seconds_bucket{job_type="report.generate",le="+Inf"} 2
job_execution_duration_seconds_sum{job_type="report.generate"} 0.27
job_execution_duration_seconds_count{job_type="report.generate"} 2
# HELP jobs_submitted_total Job submissions, by result.
# TYPE jobs_submitted_total counter
`

describe('parsePrometheusText', () => {
  it('parses values, labels and ignores comments', () => {
    const parsed = parsePrometheusText(text)
    expect(parsed.byName.get('jobs_queue_depth')).toHaveLength(2)
    expect(parsed.byName.get('worker_expired_leases_total')?.[0].labels).toEqual({
      outcome: 'requeued',
    })
    expect(parsed.byName.get('worker_heartbeat_failures_total')?.[0].value).toBe(
      Number.POSITIVE_INFINITY,
    )
  })

  it('parses HELP and TYPE metadata from the exposition text', () => {
    const parsed = parsePrometheusText(text)
    expect(parsed.metadata.get('jobs_queue_depth')).toEqual({
      name: 'jobs_queue_depth',
      help: 'Current queued jobs',
      type: 'gauge',
    })
    expect(parsed.metadata.get('worker_expired_leases_total')?.type).toBe('counter')
    expect(parsed.metadata.get('worker_heartbeat_failures_total')).toBeUndefined()
  })

  it('ignores non-finite values in aggregations', () => {
    const parsed = parsePrometheusText(text)
    expect(sumSamples(parsed, 'worker_heartbeat_failures_total')).toBeNull()
    expect(sumSamples(parsed, 'worker_expired_leases_total')).toBe(6)
    expect(maxSamples(parsed, 'jobs_queue_depth')).toBe(12)
  })

  it('returns null for unknown metrics', () => {
    expect(sumSamples(parsePrometheusText(text), 'unknown_metric')).toBeNull()
  })
})

describe('buildMetricCatalog', () => {
  it('groups histogram suffix samples under the base metric from TYPE metadata', () => {
    const catalog = buildMetricCatalog(parsePrometheusText(histogramText))
    const histogram = catalog.find((entry) => entry.name === 'job_execution_duration_seconds')

    expect(histogram?.type).toBe('histogram')
    expect(histogram?.help).toBe('Handler execution duration in seconds.')
    expect(histogram?.sampleNames).toEqual([
      'job_execution_duration_seconds_bucket',
      'job_execution_duration_seconds_count',
      'job_execution_duration_seconds_sum',
    ])
    expect(histogram?.samples).toHaveLength(4)
  })

  it('includes registered metrics that have no samples', () => {
    const catalog = buildMetricCatalog(parsePrometheusText(histogramText))
    const submitted = catalog.find((entry) => entry.name === 'jobs_submitted_total')

    expect(submitted?.type).toBe('counter')
    expect(submitted?.samples).toEqual([])
  })

  it('formats labels without inventing label names', () => {
    const parsed = parsePrometheusText(text)
    const sample = parsed.byName.get('worker_expired_leases_total')?.[0]
    expect(sample).toBeDefined()
    expect(formatMetricLabels(sample!)).toBe('{outcome="requeued"}')
  })
})

describe('counterDelta', () => {
  it('returns null without two samples', () => {
    expect(counterDelta(5, null)).toBeNull()
  })

  it('returns the positive difference', () => {
    expect(counterDelta(9, 5)).toBe(4)
  })

  it('reports counter resets as unknown rather than zero', () => {
    expect(counterDelta(2, 5)).toBeNull()
  })
})
