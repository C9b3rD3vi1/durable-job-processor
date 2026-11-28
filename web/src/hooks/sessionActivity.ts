import { useSyncExternalStore } from 'react'

export type SessionActivityAction = 'cancel' | 'replay'
export type SessionActivityOutcome = 'success' | 'error'

export interface SessionActivityEvent {
  id: string
  recordedAt: string
  action: SessionActivityAction
  jobId: string
  jobType: string | null
  httpStatus: number
  observedStatus: string | null
  cancelRequested: boolean
  outcome: SessionActivityOutcome
  errorCode: string | null
  message: string | null
}

export type SessionActivityInput = Omit<SessionActivityEvent, 'id' | 'recordedAt'>

const STORAGE_KEY = 'djp.session.activity.v1'
const MAX_EVENTS = 100
const EMPTY: SessionActivityEvent[] = []

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isSessionActivityEvent(value: unknown): value is SessionActivityEvent {
  if (!isRecord(value)) return false
  return (
    typeof value.id === 'string' &&
    typeof value.recordedAt === 'string' &&
    (value.action === 'cancel' || value.action === 'replay') &&
    typeof value.jobId === 'string' &&
    (typeof value.jobType === 'string' || value.jobType === null) &&
    typeof value.httpStatus === 'number' &&
    Number.isFinite(value.httpStatus) &&
    (typeof value.observedStatus === 'string' || value.observedStatus === null) &&
    typeof value.cancelRequested === 'boolean' &&
    (value.outcome === 'success' || value.outcome === 'error') &&
    (typeof value.errorCode === 'string' || value.errorCode === null) &&
    (typeof value.message === 'string' || value.message === null)
  )
}

function readSnapshot(): SessionActivityEvent[] {
  if (typeof sessionStorage === 'undefined') return EMPTY
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return EMPTY
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return EMPTY
    return parsed.filter(isSessionActivityEvent).slice(0, MAX_EVENTS)
  } catch {
    return EMPTY
  }
}

let snapshot: SessionActivityEvent[] = readSnapshot()
const listeners = new Set<() => void>()

function getSnapshot(): SessionActivityEvent[] {
  return snapshot
}

function getServerSnapshot(): SessionActivityEvent[] {
  return EMPTY
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function persist(events: SessionActivityEvent[]): void {
  snapshot = events
  if (typeof sessionStorage !== 'undefined') {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(events))
    } catch {
      // Session storage may be disabled; the in-memory log still applies.
    }
  }
  for (const listener of listeners) {
    listener()
  }
}

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

export function recordMutationActivity(input: SessionActivityInput): void {
  const event: SessionActivityEvent = {
    ...input,
    id: createId(),
    recordedAt: new Date().toISOString(),
  }
  persist([event, ...snapshot].slice(0, MAX_EVENTS))
}

export function clearSessionActivity(): void {
  persist(EMPTY)
}

export function useSessionActivity(): SessionActivityEvent[] {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
