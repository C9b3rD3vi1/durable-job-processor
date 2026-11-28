import { fetchJson } from './client'
import type { HealthResponse } from './types'

export function getLiveness(signal?: AbortSignal) {
  return fetchJson<HealthResponse>('/health/live', { signal })
}

export function getReadiness(signal?: AbortSignal) {
  return fetchJson<HealthResponse>('/health/ready', { signal })
}
