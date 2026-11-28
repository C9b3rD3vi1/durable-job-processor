import { afterEach, describe, expect, it, vi } from 'vitest'
import { listJobs } from './jobs'

function mockFetch() {
  const fn = vi.fn().mockResolvedValue(
    new Response(JSON.stringify({ jobs: [] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
  vi.stubGlobal('fetch', fn)
  return fn
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('listJobs', () => {
  it('serializes implemented filters only', async () => {
    const fetchMock = mockFetch()
    await listJobs({
      status: 'dead',
      job_type: 'report.generate',
      created_after: '2026-01-01T00:00:00Z',
      limit: 25,
      cursor: 'abc',
    })

    const url = fetchMock.mock.calls[0][0] as string
    expect(url).toBe(
      '/api/v1/jobs?status=dead&job_type=report.generate&created_after=2026-01-01T00%3A00%3A00Z&limit=25&cursor=abc',
    )
  })

  it('rejects out-of-range limits before sending a request', async () => {
    const fetchMock = mockFetch()
    await expect(listJobs({ limit: 101 })).rejects.toThrow('limit must be between 1 and 100')
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
