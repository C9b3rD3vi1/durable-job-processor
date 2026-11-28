import { useSyncExternalStore } from 'react'

export type PollingMode = 'default' | 'fast' | 'normal' | 'slow' | 'off'

export interface PollingSettings {
  mode: PollingMode
}

export const POLLING_MODES: readonly PollingMode[] = ['default', 'fast', 'normal', 'slow', 'off']

export const POLLING_MODE_DETAILS: Record<PollingMode, { label: string; description: string }> = {
  default: {
    label: 'Default',
    description: 'Page defaults: about 15s for jobs and metrics, 30s for health.',
  },
  fast: { label: 'Fast', description: 'Refresh every 5s while the tab is visible.' },
  normal: { label: 'Normal', description: 'Refresh every 15s while the tab is visible.' },
  slow: { label: 'Slow', description: 'Refresh every 60s while the tab is visible.' },
  off: {
    label: 'Off',
    description: 'Disable automatic refresh; use the Refresh control on each page.',
  },
}

const STORAGE_KEY = 'djp.polling.mode'
const DEFAULT_SETTINGS: PollingSettings = { mode: 'default' }

const intervals: Record<PollingMode, number | 'default' | false> = {
  default: 'default',
  fast: 5_000,
  normal: 15_000,
  slow: 60_000,
  off: false,
}

function isPollingMode(value: string | null): value is PollingMode {
  return value !== null && (POLLING_MODES as readonly string[]).includes(value)
}

function readMode(): PollingMode {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return isPollingMode(raw) ? raw : 'default'
  } catch {
    return 'default'
  }
}

let snapshot: PollingSettings = { mode: readMode() }
const listeners = new Set<() => void>()

export function getPollingSettings(): PollingSettings {
  return snapshot
}

export function subscribePollingSettings(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function setPollingMode(mode: PollingMode): void {
  snapshot = { mode }
  try {
    localStorage.setItem(STORAGE_KEY, mode)
  } catch {
    // Local storage may be disabled; the in-memory preference still applies.
  }
  for (const listener of listeners) {
    listener()
  }
}

export function resetPollingSettings(): void {
  setPollingMode('default')
}

export function usePollingSettings(): PollingSettings {
  return useSyncExternalStore(subscribePollingSettings, getPollingSettings, () => DEFAULT_SETTINGS)
}

function subscribeVisibility(listener: () => void): () => void {
  if (typeof document === 'undefined') return () => undefined
  document.addEventListener('visibilitychange', listener)
  return () => {
    document.removeEventListener('visibilitychange', listener)
  }
}

function getVisibilitySnapshot(): string {
  return typeof document === 'undefined' ? 'visible' : document.visibilityState
}

export function useOperationalRefreshInterval(baseMs: number): number | false {
  const settings = usePollingSettings()
  const visibility = useSyncExternalStore(
    subscribeVisibility,
    getVisibilitySnapshot,
    () => 'visible',
  )
  const configured = intervals[settings.mode]
  const interval = configured === 'default' ? baseMs : configured
  if (interval === false || visibility === 'hidden') return false
  return interval
}
