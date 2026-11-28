import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, fetchJson, fetchText } from './client'

function mockFetch(response: Response) {
  const fn = vi.fn().mockResolvedValue(response)
  vi.stubGlobal('fetch', fn)
  return fn
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('fetchJson', () => {
  it('returns parsed JSON and response metadata', async () => {
    const fetchMock = mockFetch(
      new Response(JSON.stringify({ jobs: [], next_cursor: 'next' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    const result = await fetchJson<{ jobs: unknown[]; next_cursor?: string }>(
      '/v1/jobs',
      {},
      '/api',
    )

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/jobs',
      expect.objectContaining({ headers: expect.any(Headers) }),
    )
    expect(result.data.next_cursor).toBe('next')
    expect(result.status).toBe(200)
  })

  it('maps the implemented error envelope to ApiError', async () => {
    mockFetch(
      new Response(JSON.stringify({ error: { code: 'invalid_query', message: 'bad limit' } }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    await expect(fetchJson('/v1/jobs', {}, '/api')).rejects.toMatchObject({
      name: 'ApiError',
      status: 400,
      code: 'invalid_query',
      message: 'bad limit',
    } satisfies Partial<ApiError>)
  })

  it('captures Retry-After on rate-limit responses', async () => {
    mockFetch(
      new Response(JSON.stringify({ error: { code: 'rate_limited', message: 'slow down' } }), {
        status: 429,
        headers: { 'Content-Type': 'application/json', 'Retry-After': '12' },
      }),
    )

    await expect(fetchJson('/v1/jobs', {}, '/api')).rejects.toMatchObject({
      code: 'rate_limited',
      retryAfter: '12',
    })
  })
})

describe('fetchText', () => {
  it('returns non-JSON text from a successful response', async () => {
    mockFetch(new Response('# HELP jobs_total Count\n', { status: 200 }))

    const text = await fetchText('/metrics', {}, '/api-metrics')

    expect(text).toBe('# HELP jobs_total Count\n')
  })

  it('maps failures to ApiError', async () => {
    mockFetch(new Response('unauthorized', { status: 401 }))

    await expect(fetchText('/metrics', {}, '/api-metrics')).rejects.toMatchObject({
      name: 'ApiError',
      status: 401,
      code: 'http_401',
      message: 'unauthorized',
    })
  })
})
