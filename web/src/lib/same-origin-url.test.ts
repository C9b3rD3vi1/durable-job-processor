import { describe, expect, it } from 'vitest'
import { assertSameOriginBaseUrl } from './same-origin-url'

describe('assertSameOriginBaseUrl', () => {
  it('accepts same-origin paths', () => {
    expect(() => assertSameOriginBaseUrl('VITE_API_BASE_URL', '/api')).not.toThrow()
    expect(() => assertSameOriginBaseUrl('VITE_METRICS_BASE_URL', '/api-metrics/')).not.toThrow()
    expect(() => assertSameOriginBaseUrl('VITE_API_BASE_URL', undefined)).not.toThrow()
  })

  it('rejects absolute, network-path, backslash and control-character values', () => {
    expect(() => assertSameOriginBaseUrl('VITE_API_BASE_URL', 'https://example.test')).toThrow(
      /same-origin path/,
    )
    expect(() => assertSameOriginBaseUrl('VITE_API_BASE_URL', '//example.test')).toThrow(
      /same-origin path/,
    )
    expect(() => assertSameOriginBaseUrl('VITE_API_BASE_URL', '/\\example.test')).toThrow(
      /same-origin path/,
    )
    expect(() => assertSameOriginBaseUrl('VITE_API_BASE_URL', '/api\n')).toThrow(/same-origin path/)
  })
})
