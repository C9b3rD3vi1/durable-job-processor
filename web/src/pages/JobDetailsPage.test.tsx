import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Job } from '@/api/types'
import { renderWithProviders } from '@/test/renderWithProviders'
import { JobDetailsPage } from './JobDetailsPage'

const jobId = '11111111-1111-4111-8111-111111111111'

const job: Job = {
  id: jobId,
  tenant_id: '33333333-3333-4333-8333-333333333333',
  job_type: 'report.generate',
  status: 'succeeded',
  priority: 0,
  run_at: '2026-01-01T00:00:00Z',
  attempts: 1,
  max_attempts: 5,
  replay_count: 1,
  replayed_by: 'operator-key',
  replayed_at: '2026-01-01T00:02:00Z',
  result: { report_id: 'r-1', status: 'generated' },
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:01:00Z',
  started_at: '2026-01-01T00:00:10Z',
  finished_at: '2026-01-01T00:01:00Z',
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('JobDetailsPage', () => {
  it('shows public fields, derived timeline and the payload gap', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(job))
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()

    renderWithProviders(<JobDetailsPage />, {
      path: '/jobs/:id',
      route: `/jobs/${jobId}`,
    })

    expect(await screen.findByText('1 / 5 attempts')).toBeInTheDocument()
    expect(screen.getAllByText('report.generate')).toHaveLength(2)
    expect(screen.getByText('operator-key')).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Result' }))
    expect(screen.getByText(/"report_id": "r-1"/)).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Timeline' }))
    expect(screen.getByText('Derived timeline')).toBeInTheDocument()
    expect(screen.getByText('Scheduled run (run_at)')).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Payload' }))
    expect(screen.getByText('Payload is not available')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/v1/jobs/${jobId}`,
      expect.objectContaining({ headers: expect.any(Headers) }),
    )
  })

  it('reports a missing route id instead of rendering an endless skeleton', () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    renderWithProviders(<JobDetailsPage />, { path: '/jobs/', route: '/jobs/' })

    expect(screen.getByText('Invalid route')).toBeInTheDocument()
    expect(screen.getByText(/No job id was provided in the URL/)).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('renders the API error envelope as an error state', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ error: { code: 'job_not_found', message: 'job not found' } }),
          {
            status: 404,
            headers: { 'Content-Type': 'application/json' },
          },
        ),
      ),
    )

    renderWithProviders(<JobDetailsPage />, {
      path: '/jobs/:id',
      route: `/jobs/${jobId}`,
    })

    expect(await screen.findByText(/job_not_found \(404\): job not found/)).toBeInTheDocument()
  })
})
