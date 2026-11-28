export const JOB_STATUSES = [
  'queued',
  'running',
  'retry_wait',
  'succeeded',
  'dead',
  'cancelled',
] as const

export type JobStatus = (typeof JOB_STATUSES)[number]

export interface Job {
  id: string
  tenant_id: string
  job_type: string
  status: JobStatus
  priority: number
  run_at: string
  attempts: number
  max_attempts: number
  result?: unknown
  last_error?: string
  replay_count: number
  replayed_by?: string
  replayed_at?: string
  cancel_requested_at?: string
  created_at: string
  updated_at: string
  started_at?: string
  finished_at?: string
}

export interface ListJobsParams {
  status?: JobStatus
  job_type?: string
  created_after?: string
  created_before?: string
  limit?: number
  cursor?: string
}

export interface ListJobsResponse {
  jobs: Job[]
  next_cursor?: string
}

export interface HealthResponse {
  status: string
}

export interface ErrorEnvelope {
  error: {
    code: string
    message: string
  }
}
