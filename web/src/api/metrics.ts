import { fetchText } from './client'

export interface MetricsSourceResult {
  ok: boolean
  text: string
  error: string | null
}

export interface MetricsSources {
  api: MetricsSourceResult
  worker: MetricsSourceResult
}

export class MetricsFetchError extends Error {
  readonly results: MetricsSources

  constructor(results: MetricsSources) {
    const messages = [results.api.error, results.worker.error].filter(Boolean).join('; ')
    super(`All metrics sources failed: ${messages || 'unknown error'}`)
    this.name = 'MetricsFetchError'
    this.results = results
  }
}

async function readSource(path: string, signal?: AbortSignal): Promise<MetricsSourceResult> {
  try {
    return { ok: true, text: await fetchText(path, { signal }), error: null }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown metrics error'
    return { ok: false, text: '', error: message }
  }
}

export async function fetchMetricsSources(signal?: AbortSignal): Promise<MetricsSources> {
  const [api, worker] = await Promise.all([
    readSource('/api/metrics', signal),
    readSource('/worker/metrics', signal),
  ])
  const results = { api, worker }

  // A total outage is a query failure so React Query can retry it. A partial
  // outage stays a successful result so the UI can still show the target that
  // responded and the per-target error for the one that did not.
  if (!api.ok && !worker.ok) {
    throw new MetricsFetchError(results)
  }

  return results
}
