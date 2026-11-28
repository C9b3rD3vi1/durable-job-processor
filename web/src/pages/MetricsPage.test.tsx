import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/renderWithProviders'
import { MetricsPage } from './MetricsPage'

const apiMetrics = `# HELP jobs_queue_depth Jobs ready to claim across the whole queue.
# TYPE jobs_queue_depth gauge
jobs_queue_depth 3
# HELP job_execution_duration_seconds Handler execution duration in seconds.
# TYPE job_execution_duration_seconds histogram
job_execution_duration_seconds_bucket{job_type="report.generate",le="+Inf"} 2
job_execution_duration_seconds_sum{job_type="report.generate"} 0.27
job_execution_duration_seconds_count{job_type="report.generate"} 2
`

const workerMetrics = `# HELP worker_active_count Handlers currently executing in this process.
# TYPE worker_active_count gauge
worker_active_count 1
`

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('MetricsPage', () => {
  it('renders HELP metadata, grouped histogram samples and a local catalog filter', async () => {
    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
      const url = String(input)
      if (url.startsWith('/api-metrics/api')) return Promise.resolve(new Response(apiMetrics))
      if (url.startsWith('/api-metrics/worker')) {
        return Promise.resolve(new Response(workerMetrics))
      }
      return Promise.resolve(new Response('', { status: 404 }))
    })
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()

    renderWithProviders(<MetricsPage />, { path: '/metrics', route: '/metrics' })

    expect(await screen.findByText('Handler execution duration in seconds.')).toBeInTheDocument()
    expect(screen.getByText('job_execution_duration_seconds')).toBeInTheDocument()
    expect(screen.getByText('job_execution_duration_seconds_bucket')).toBeInTheDocument()
    expect(screen.getByText('job_execution_duration_seconds_sum')).toBeInTheDocument()
    const summary = screen.getByRole('region', { name: 'API metric summary' })
    expect(within(summary).getAllByText('2')).toHaveLength(2)

    await user.type(screen.getByLabelText('Filter API metric catalog'), 'jobs_queue_depth')
    await waitFor(() => {
      expect(screen.queryByText('Handler execution duration in seconds.')).not.toBeInTheDocument()
    })

    await user.click(screen.getByRole('tab', { name: 'Worker metrics' }))
    expect(
      await screen.findByText('Handlers currently executing in this process.'),
    ).toBeInTheDocument()
  })
})
