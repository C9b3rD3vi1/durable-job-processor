import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Job } from '@/api/types'
import { renderWithProviders } from '@/test/renderWithProviders'
import { JobsPage } from './JobsPage'

const jobIdOne = '11111111-1111-4111-8111-111111111111'
const jobIdTwo = '22222222-2222-4222-8222-222222222222'

function makeJob(id: string, jobType: string): Job {
  return {
    id,
    tenant_id: '33333333-3333-4333-8333-333333333333',
    job_type: jobType,
    status: 'queued',
    priority: 0,
    run_at: '2026-01-01T00:00:00Z',
    attempts: 0,
    max_attempts: 5,
    replay_count: 0,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  }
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

describe('JobsPage', () => {
  it('renders real rows and filters only the loaded page', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        jobs: [makeJob(jobIdOne, 'report.generate'), makeJob(jobIdTwo, 'email.send')],
      }),
    )
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()

    renderWithProviders(<JobsPage />, { path: '/jobs', route: '/jobs' })

    expect(await screen.findByText('report.generate')).toBeInTheDocument()
    expect(screen.getByText('email.send')).toBeInTheDocument()

    const table = screen.getByRole('region', { name: 'Job records table' })
    expect(table).toHaveAttribute('tabindex', '0')
    expect(within(table).getAllByRole('columnheader')).toHaveLength(8)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: `Cancel job ${jobIdOne}` }))
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    await user.keyboard('{Escape}')
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    await user.type(screen.getByLabelText('Filter loaded jobs'), 'email.send')

    await waitFor(() => {
      expect(screen.queryByText('report.generate')).not.toBeInTheDocument()
    })
    expect(screen.getByText('email.send')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('uses next_cursor for the following page', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ jobs: [makeJob(jobIdOne, 'report.generate')], next_cursor: 'cursor-2' }),
      )
      .mockResolvedValueOnce(jsonResponse({ jobs: [makeJob(jobIdTwo, 'email.send')] }))
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()

    renderWithProviders(<JobsPage />, { path: '/jobs', route: '/jobs' })
    expect(await screen.findByText('report.generate')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Next/i }))

    expect(await screen.findByText('email.send')).toBeInTheDocument()
    await waitFor(() => {
      expect(fetchMock.mock.calls[1][0]).toContain('cursor=cursor-2')
    })
  })

  it('exposes full job IDs and marks invalid date filters', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse({ jobs: [makeJob(jobIdOne, 'report.generate')] })),
    )
    const user = userEvent.setup()

    renderWithProviders(<JobsPage />, { path: '/jobs', route: '/jobs' })

    expect(await screen.findByRole('link', { name: `Job ${jobIdOne}` })).toBeInTheDocument()

    await user.type(screen.getByLabelText('Created after'), 'not-a-date')
    await user.click(screen.getByRole('button', { name: 'Apply filters' }))

    expect(screen.getByLabelText('Created after')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('alert')).toHaveTextContent(/RFC3339/)
  })
})
