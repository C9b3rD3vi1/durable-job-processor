import { describe, expect, it } from 'vitest'
import { formatMetricValue } from './format'

describe('formatMetricValue', () => {
  it('formats finite metric values', () => {
    expect(formatMetricValue(1234.5)).toBe('1,234.5')
  })

  it('shows an em dash instead of NaN or infinity', () => {
    expect(formatMetricValue(Number.NaN)).toBe('—')
    expect(formatMetricValue(Number.POSITIVE_INFINITY)).toBe('—')
    expect(formatMetricValue(Number.NEGATIVE_INFINITY)).toBe('—')
  })

  it('shows an em dash for absent values', () => {
    expect(formatMetricValue(null)).toBe('—')
    expect(formatMetricValue(undefined)).toBe('—')
  })
})
