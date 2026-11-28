import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchMetricsSources, MetricsFetchError } from './metrics'

function mockFetch(responses: Response[]) {
  const fn = vi.fn()
  for (const response of responses) {
    fn.mockResolvedValueOnce(response)
  }
  vi.stubGlobal('fetch', fn)
  return fn
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('fetchMetricsSources', () => {
  it('throws a retryable error when every target fails', async () => {
    const fetchMock = mockFetch([
      new Response('api down', { status: 500 }),
      new Response('worker down', { status: 500 }),
    ])

    const promise = fetchMetricsSources()
    await expect(promise).rejects.toBeInstanceOf(MetricsFetchError)
    await expect(promise).rejects.toMatchObject({
      name: 'MetricsFetchError',
      results: {
        api: { ok: false, error: 'api down' },
        worker: { ok: false, error: 'worker down' },
      },
    })
    expect(fetchMock).toHaveBeenCalledWith('/api-metrics/api/metrics', expect.any(Object))
    expect(fetchMock).toHaveBeenCalledWith('/api-metrics/worker/metrics', expect.any(Object))
  })

  it('preserves per-target state when only one target fails', async () => {
    mockFetch([
      new Response('api down', { status: 500 }),
      new Response(
        '# HELP worker_active_count workers\n# TYPE worker_active_count gauge\nworker_active_count 2\n',
        {
          status: 200,
        },
      ),
    ])

    await expect(fetchMetricsSources()).resolves.toMatchObject({
      api: { ok: false, error: 'api down' },
      worker: { ok: true, text: expect.stringContaining('worker_active_count 2') },
    })
  })
})
