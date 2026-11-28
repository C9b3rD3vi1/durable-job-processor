import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Job } from '@/api/types'
import { renderWithProviders } from '@/test/renderWithProviders'
import { DeadLetterPage } from './DeadLetterPage'

const jobId = '11111111-1111-4111-8111-111111111111'

const deadJob: Job = {
  id: jobId,
  tenant_id: '33333333-3333-4333-8333-333333333333',
  job_type: 'report.generate',
  status: 'dead',
  priority: 0,
  run_at: '2026-01-01T00:00:00Z',
  attempts: 5,
  max_attempts: 5,
  replay_count: 0,
  last_error: 'handler exhausted retries',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:05:00Z',
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('DeadLetterPage', () => {
  it('lists dead jobs with the implemented status filter and offers replay only', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ jobs: [deadJob] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    renderWithProviders(<DeadLetterPage />, {
      path: '/dead-letter',
      route: '/dead-letter',
    })

    expect(await screen.findByText('report.generate')).toBeInTheDocument()
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/jobs?status=dead&limit=50')
    expect(screen.getByRole('button', { name: `Replay job ${jobId}` })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: `Cancel job ${jobId}` })).not.toBeInTheDocument()
  })
})
