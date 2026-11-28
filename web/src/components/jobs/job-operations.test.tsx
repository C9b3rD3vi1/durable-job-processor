import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Job } from '@/api/types'
import { clearSessionActivity } from '@/hooks/sessionActivity'
import { renderWithProviders } from '@/test/renderWithProviders'
import { JobOperations } from './job-operations'

const jobId = '11111111-1111-4111-8111-111111111111'

function makeJob(status: Job['status'], overrides: Partial<Job> = {}): Job {
  return {
    id: jobId,
    tenant_id: '33333333-3333-4333-8333-333333333333',
    job_type: 'report.generate',
    status,
    priority: 0,
    run_at: '2026-01-01T00:00:00Z',
    attempts: 2,
    max_attempts: 5,
    replay_count: 0,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
    ...init,
  })
}

afterEach(() => {
  clearSessionActivity()
  vi.unstubAllGlobals()
})

describe('JobOperations', () => {
  it('reports a cooperative cancellation from status 202 and the Cancel-Requested header', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(makeJob('running', { cancel_requested_at: '2026-01-01T00:00:30Z' }), {
        status: 202,
        headers: { 'Content-Type': 'application/json', 'Cancel-Requested': 'true' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()

    renderWithProviders(<JobOperations job={makeJob('running')} />)

    await user.click(screen.getByRole('button', { name: `Cancel job ${jobId}` }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Confirm cancel' }))

    expect(await screen.findByText('Cancellation requested')).toBeInTheDocument()
    expect(
      screen.getByText(/The server returned 202 with Cancel-Requested: true/),
    ).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/v1/jobs/${jobId}/cancel`,
      expect.objectContaining({ method: 'POST' }),
    )
    expect(sessionStorage.getItem('djp.session.activity.v1')).toContain('"httpStatus":202')
  })

  it('offers replay for a dead job and reports the server-enforced 403', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(
        {
          error: { code: 'forbidden', message: 'operator role is required to replay dead jobs' },
        },
        { status: 403 },
      ),
    )
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()

    renderWithProviders(<JobOperations job={makeJob('dead')} />)

    await user.click(screen.getByRole('button', { name: `Replay job ${jobId}` }))
    expect(screen.getByText(/The server enforces the role/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Confirm replay' }))

    expect(await screen.findByText('Operator role required')).toBeInTheDocument()
    expect(screen.getByText(/The server rejected the replay/)).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/v1/jobs/${jobId}/replay`,
      expect.objectContaining({ method: 'POST' }),
    )
    expect(sessionStorage.getItem('djp.session.activity.v1')).toContain('"errorCode":"forbidden"')
  })

  it('reports a successful replay as retry_wait with the returned replay count', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(
          makeJob('retry_wait', {
            attempts: 0,
            replay_count: 1,
            replayed_at: '2026-01-01T00:02:00Z',
          }),
        ),
      ),
    )
    const user = userEvent.setup()

    renderWithProviders(<JobOperations job={makeJob('dead')} />)

    await user.click(screen.getByRole('button', { name: `Replay job ${jobId}` }))
    await user.click(screen.getByRole('button', { name: 'Confirm replay' }))

    expect(await screen.findByText('Replay accepted')).toBeInTheDocument()
    expect(screen.getByText(/Current status: Retry wait; replay_count is 1/)).toBeInTheDocument()
  })
})
