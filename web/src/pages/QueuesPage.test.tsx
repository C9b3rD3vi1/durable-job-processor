import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Job } from '@/api/types'
import { renderWithProviders } from '@/test/renderWithProviders'
import { QueuesPage } from './QueuesPage'

const job: Job = {
  id: '11111111-1111-4111-8111-111111111111',
  tenant_id: '33333333-3333-4333-8333-333333333333',
  job_type: 'report.generate',
  status: 'queued',
  priority: 0,
  run_at: '2026-01-01T00:00:00Z',
  attempts: 0,
  max_attempts: 5,
  replay_count: 0,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
}

const workerMetrics = `# HELP jobs_queue_depth Jobs ready to claim across the whole queue.
# TYPE jobs_queue_depth gauge
jobs_queue_depth 3
# HELP jobs_oldest_due_seconds Age in seconds of the oldest due job.
# TYPE jobs_oldest_due_seconds gauge
jobs_oldest_due_seconds 42
`

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('QueuesPage', () => {
  it('shows shared queue gauges and job types observed from the API list page', async () => {
    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
      const url = String(input)
      if (url.startsWith('/api-metrics/api')) return Promise.resolve(new Response(''))
      if (url.startsWith('/api-metrics/worker')) {
        return Promise.resolve(new Response(workerMetrics))
      }
      return Promise.resolve(jsonResponse({ jobs: [job] }))
    })
    vi.stubGlobal('fetch', fetchMock)

    renderWithProviders(<QueuesPage />, { path: '/queues', route: '/queues' })

    expect(await screen.findByText('report.generate')).toBeInTheDocument()
    const gauges = screen.getByRole('region', { name: 'Queue gauges' })
    expect(within(gauges).getByText('3')).toBeInTheDocument()
    expect(within(gauges).getByText('42s')).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('limit=100'))).toBe(true)
  })
})
