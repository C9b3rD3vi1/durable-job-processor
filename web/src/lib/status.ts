import type { JobStatus } from '@/api/types'

export const STATUS_LABELS: Record<JobStatus, string> = {
  queued: 'Queued',
  running: 'Running',
  retry_wait: 'Retry wait',
  succeeded: 'Succeeded',
  dead: 'Dead letter',
  cancelled: 'Cancelled',
}

export const STATUS_BADGE_CLASSES: Record<JobStatus, string> = {
  queued: 'bg-sky-50 text-sky-700 ring-sky-200',
  running: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  retry_wait: 'bg-amber-50 text-amber-700 ring-amber-200',
  succeeded: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  dead: 'bg-rose-50 text-rose-700 ring-rose-200',
  cancelled: 'bg-slate-100 text-slate-600 ring-slate-200',
}

export const TERMINAL_STATUSES: readonly JobStatus[] = ['succeeded', 'dead', 'cancelled']

export function isTerminalStatus(status: JobStatus): boolean {
  return TERMINAL_STATUSES.includes(status)
}
