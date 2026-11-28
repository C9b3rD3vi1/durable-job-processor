import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/renderWithProviders'
import { WorkersPage } from './WorkersPage'

const apiMetrics = `# HELP worker_active_count Handlers currently executing in this process.
# TYPE worker_active_count gauge
worker_active_count{worker_id="api-1"} 2
# HELP db_pool_in_use Database connections currently acquired.
# TYPE db_pool_in_use gauge
db_pool_in_use 4
`

const workerMetrics = `# HELP worker_active_count Handlers currently executing in this process.
# TYPE worker_active_count gauge
worker_active_count{worker_id="worker-1"} 1
# HELP db_pool_max_conns Configured maximum database connections.
# TYPE db_pool_max_conns gauge
db_pool_max_conns 10
`

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('WorkersPage', () => {
  it('summarizes reachable targets and shows raw active handler samples', async () => {
    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
      const url = String(input)
      if (url.startsWith('/api-metrics/api')) return Promise.resolve(new Response(apiMetrics))
      if (url.startsWith('/api-metrics/worker')) {
        return Promise.resolve(new Response(workerMetrics))
      }
      return Promise.resolve(new Response('', { status: 404 }))
    })
    vi.stubGlobal('fetch', fetchMock)

    renderWithProviders(<WorkersPage />, { path: '/workers', route: '/workers' })

    expect(await screen.findAllByText('Reachable')).toHaveLength(2)
    expect(screen.getByText('{worker_id="api-1"}')).toBeInTheDocument()
    expect(screen.getByText('{worker_id="worker-1"}')).toBeInTheDocument()
    const health = screen.getByRole('region', { name: 'Worker health' })
    expect(within(health).getByText('3')).toBeInTheDocument()
    const pools = screen.getByRole('region', { name: 'Database pools' })
    expect(within(pools).getByText('10')).toBeInTheDocument()
  })

  it('shows an em dash when a metric is absent instead of rendering NaN', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() => Promise.resolve(new Response(''))),
    )

    renderWithProviders(<WorkersPage />, { path: '/workers', route: '/workers' })

    expect(await screen.findAllByText('Reachable')).toHaveLength(2)
    expect(screen.queryByText('NaN')).not.toBeInTheDocument()
    const health = screen.getByRole('region', { name: 'Worker health' })
    expect(within(health).getAllByText('—').length).toBeGreaterThan(0)
  })
})
