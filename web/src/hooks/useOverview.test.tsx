import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useOverviewStats } from './useOverview'

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
})

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('useOverviewStats', () => {
  it('uses one bounded page per status plus one recent page', async () => {
    const fetchMock = vi.fn().mockImplementation(() =>
      Promise.resolve(
        new Response(JSON.stringify({ jobs: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    )
    vi.stubGlobal('fetch', fetchMock)

    const { result } = renderHook(() => useOverviewStats(), { wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    const urls = fetchMock.mock.calls.map(([url]) => String(url))
    expect(urls).toHaveLength(7)
    expect(urls.filter((url) => url.includes('status='))).toHaveLength(6)
    expect(urls.some((url) => url.includes('limit=100'))).toBe(true)
    expect(urls.some((url) => url.includes('cursor='))).toBe(false)
  })
})
