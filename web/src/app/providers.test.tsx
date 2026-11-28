import { useQuery } from '@tanstack/react-query'
import { fireEvent, render, waitFor } from '@testing-library/react'
import type { ReactElement } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { resetPollingSettings, setPollingMode } from '@/hooks/polling'
import { Providers } from './providers'

function setVisibility(value: DocumentVisibilityState): void {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => value,
  })
}

function Probe({ queryKey, onFetch }: { queryKey: string[]; onFetch: () => void }): ReactElement {
  const query = useQuery({
    queryKey,
    queryFn: async () => {
      onFetch()
      return 'ok'
    },
  })
  return <span data-testid="calls">{String(query.data ? 1 : 0)}</span>
}

afterEach(() => {
  resetPollingSettings()
  setVisibility('visible')
})

describe('Providers visibility catch-up', () => {
  it('refetches active queries when a hidden tab becomes visible', async () => {
    let calls = 0
    render(
      <Providers>
        <Probe
          queryKey={['visibility', 'catch-up']}
          onFetch={() => {
            calls += 1
          }}
        />
      </Providers>,
    )

    await waitFor(() => expect(calls).toBe(1))

    setVisibility('hidden')
    fireEvent(document, new Event('visibilitychange'))
    expect(calls).toBe(1)

    setVisibility('visible')
    fireEvent(document, new Event('visibilitychange'))
    await waitFor(() => expect(calls).toBe(2))
  })

  it('does not refetch automatically when polling is off', async () => {
    setPollingMode('off')
    let calls = 0
    render(
      <Providers>
        <Probe
          queryKey={['visibility', 'off']}
          onFetch={() => {
            calls += 1
          }}
        />
      </Providers>,
    )

    await waitFor(() => expect(calls).toBe(1))

    setVisibility('hidden')
    fireEvent(document, new Event('visibilitychange'))
    setVisibility('visible')
    fireEvent(document, new Event('visibilitychange'))
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(calls).toBe(1)
  })
})
