import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import {
  resetPollingSettings,
  setPollingMode,
  useOperationalRefreshInterval,
  usePollingSettings,
} from './polling'

afterEach(() => {
  resetPollingSettings()
})

describe('polling settings', () => {
  it('persists a browser-local refresh preference', () => {
    const { result } = renderHook(() => usePollingSettings())

    act(() => setPollingMode('slow'))

    expect(result.current.mode).toBe('slow')
    expect(localStorage.getItem('djp.polling.mode')).toBe('slow')
  })

  it('translates the preference into a query refresh interval', () => {
    const { result } = renderHook(() => useOperationalRefreshInterval(15_000))

    expect(result.current).toBe(15_000)
    act(() => setPollingMode('fast'))
    expect(result.current).toBe(5_000)
    act(() => setPollingMode('off'))
    expect(result.current).toBe(false)
    act(() => resetPollingSettings())
    expect(result.current).toBe(15_000)
  })
})
