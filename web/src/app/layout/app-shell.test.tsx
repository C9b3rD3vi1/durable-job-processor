import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/renderWithProviders'
import { AppShell } from './app-shell'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('AppShell', () => {
  it('provides a skip link, labeled navigation and Escape-to-close mobile menu', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ status: 'ready' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    )
    const user = userEvent.setup()

    renderWithProviders(<AppShell />, { path: '/', route: '/' })

    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute(
      'href',
      '#main-content',
    )
    expect(screen.getByRole('navigation', { name: 'Main navigation' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Dead-letter' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Open navigation' }))
    expect(screen.getAllByRole('button', { name: /Close navigation/ }).length).toBeGreaterThan(0)

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('button', { name: 'Close navigation' })).not.toBeInTheDocument()
  })

  it('allows a manual readiness refresh', async () => {
    let calls = 0
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() => {
        calls += 1
        return Promise.resolve(
          new Response(JSON.stringify({ status: 'ready' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        )
      }),
    )
    const user = userEvent.setup()

    renderWithProviders(<AppShell />, { path: '/', route: '/' })

    expect(await screen.findByText('API ready')).toBeInTheDocument()
    expect(calls).toBe(1)

    await user.click(screen.getByRole('button', { name: 'Refresh API readiness' }))

    expect(calls).toBe(2)
  })
})
