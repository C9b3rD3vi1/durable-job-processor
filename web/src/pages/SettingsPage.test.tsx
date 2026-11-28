import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearSessionActivity, resetPollingSettings } from '@/hooks'
import { renderWithProviders } from '@/test/renderWithProviders'
import { SettingsPage } from './SettingsPage'

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}

beforeEach(() => {
  resetPollingSettings()
  clearSessionActivity()
})

afterEach(() => {
  resetPollingSettings()
  clearSessionActivity()
  vi.unstubAllGlobals()
})

describe('SettingsPage', () => {
  it('reports real connection state and persists the polling preference locally', async () => {
    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
      const url = String(input)
      if (url.startsWith('/api/health/')) return Promise.resolve(jsonResponse({ status: 'ok' }))
      if (url.startsWith('/api-metrics/')) return Promise.resolve(new Response(''))
      return Promise.resolve(new Response('', { status: 404 }))
    })
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()

    renderWithProviders(<SettingsPage />, { path: '/settings', route: '/settings' })

    expect(await screen.findAllByText('status: ok')).toHaveLength(2)
    expect(await screen.findAllByText('HTTP 200 Prometheus text received')).toHaveLength(2)
    expect(screen.getByText(/never enter client JavaScript or browser storage/)).toBeInTheDocument()

    await user.click(screen.getByRole('radio', { name: /Fast/ }))

    expect(localStorage.getItem('djp.polling.mode')).toBe('fast')
    expect(screen.getByText(/Refresh every 5s while the tab is visible/)).toBeInTheDocument()
  })

  it('shows real error details when health or metrics requests fail', async () => {
    const errorBody = JSON.stringify({ error: { code: 'internal_error', message: 'failed' } })
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((input: RequestInfo | URL) => {
        const url = String(input)
        if (url.startsWith('/api/health/')) {
          return Promise.resolve(
            new Response(errorBody, {
              status: 500,
              headers: { 'Content-Type': 'application/json' },
            }),
          )
        }
        if (url.startsWith('/api-metrics/')) {
          return Promise.resolve(new Response('failed', { status: 500 }))
        }
        return Promise.resolve(new Response('', { status: 404 }))
      }),
    )

    renderWithProviders(<SettingsPage />, { path: '/settings', route: '/settings' })

    expect(await screen.findAllByText('internal_error (500): failed')).toHaveLength(2)
    expect(await screen.findAllByText('All metrics sources failed: failed; failed')).toHaveLength(2)
  })
})
