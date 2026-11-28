import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { MetricsSources } from '@/api/metrics'
import { useOperationalSnapshot } from './useOperationalSnapshot'

function poolExposition(maxConns: number, inUse: number): string {
  return [
    'db_pool_max_conns{config="shared"} ' + maxConns,
    'db_pool_in_use{config="shared"} ' + inUse,
    '',
  ].join('\n')
}

function sources(): MetricsSources {
  return {
    api: { ok: true, text: poolExposition(10, 3), error: null },
    worker: { ok: true, text: poolExposition(10, 4), error: null },
  }
}

describe('useOperationalSnapshot', () => {
  it('takes the maximum configured DB pool cap across targets instead of summing duplicates', () => {
    const { result } = renderHook(() => useOperationalSnapshot(sources()))

    expect(result.current.dbPoolMaxConns).toBe(10)
    expect(result.current.dbPoolInUse).toBe(7)
  })

  it('uses the reachable target when the other metrics target failed', () => {
    const { result } = renderHook(() =>
      useOperationalSnapshot({
        api: { ok: true, text: poolExposition(10, 3), error: null },
        worker: { ok: false, text: '', error: 'target unavailable' },
      }),
    )

    expect(result.current.dbPoolMaxConns).toBe(10)
    expect(result.current.dbPoolInUse).toBe(3)
  })

  it('reports no pool cap when neither metrics target is available', () => {
    const { result } = renderHook(() =>
      useOperationalSnapshot({
        api: { ok: false, text: '', error: 'target unavailable' },
        worker: { ok: false, text: '', error: 'target unavailable' },
      }),
    )

    expect(result.current.dbPoolMaxConns).toBeNull()
  })
})
