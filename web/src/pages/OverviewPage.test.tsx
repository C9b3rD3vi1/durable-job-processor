import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/renderWithProviders'
import { OverviewPage } from './OverviewPage'

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}

function errorResponse(): Response {
  return new Response(JSON.stringify({ error: { code: 'internal', message: 'down' } }), {
    status: 500,
    headers: { 'Content-Type': 'application/json' },
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('OverviewPage', () => {
  it('manually refetches and hides stale job data when the refresh fails', async () => {
    let fail = false
    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
      if (fail) return Promise.resolve(errorResponse())
      const url = String(input)
      if (url.startsWith('/api-metrics/')) {
        return Promise.resolve(
          new Response('# TYPE jobs_submitted_total counter\njobs_submitted_total 1\n'),
        )
      }
      return Promise.resolve(jsonResponse({ jobs: [] }))
    })
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()

    renderWithProviders(<OverviewPage />, { path: '/overview', route: '/overview' })

    expect(await screen.findByRole('heading', { name: 'Status distribution' })).toBeInTheDocument()
    const refresh = screen.getByRole('button', { name: 'Refresh data' })
    await waitFor(() => expect(refresh).toBeEnabled())

    const callsBeforeRefresh = fetchMock.mock.calls.length
    fail = true
    await user.click(refresh)

    expect(await screen.findByText(/internal \(500\): down/)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Status distribution' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Recent activity' })).not.toBeInTheDocument()
    expect(fetchMock.mock.calls.length).toBeGreaterThan(callsBeforeRefresh)
  })
})
