import { fetchJson, type ApiResponse } from './client'
import {
  JOB_STATUSES,
  type Job,
  type JobStatus,
  type ListJobsParams,
  type ListJobsResponse,
} from './types'

export const MIN_LIST_LIMIT = 1
export const MAX_LIST_LIMIT = 100

function assertUuid(id: string): void {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    throw new TypeError('job id must be a valid UUID')
  }
}

function buildListQuery(params: ListJobsParams): string {
  if (
    params.limit !== undefined &&
    (params.limit < MIN_LIST_LIMIT || params.limit > MAX_LIST_LIMIT)
  ) {
    throw new RangeError(`limit must be between ${MIN_LIST_LIMIT} and ${MAX_LIST_LIMIT}`)
  }
  if (params.status !== undefined && !JOB_STATUSES.includes(params.status)) {
    throw new TypeError('status must be a known job status')
  }

  const query = new URLSearchParams()
  const values: Array<[string, string | undefined]> = [
    ['status', params.status],
    ['job_type', params.job_type?.trim()],
    ['created_after', params.created_after],
    ['created_before', params.created_before],
    ['limit', params.limit?.toString()],
    ['cursor', params.cursor?.trim()],
  ]
  for (const [key, value] of values) {
    if (value) {
      query.set(key, value)
    }
  }
  const encoded = query.toString()
  return encoded ? `?${encoded}` : ''
}

export async function listJobs(
  params: ListJobsParams = {},
  signal?: AbortSignal,
): Promise<ApiResponse<ListJobsResponse>> {
  return fetchJson<ListJobsResponse>(`/v1/jobs${buildListQuery(params)}`, { signal })
}

export async function getJob(id: string, signal?: AbortSignal): Promise<ApiResponse<Job>> {
  assertUuid(id)
  return fetchJson<Job>(`/v1/jobs/${encodeURIComponent(id)}`, { signal })
}

export async function cancelJob(id: string, signal?: AbortSignal): Promise<ApiResponse<Job>> {
  assertUuid(id)
  return fetchJson<Job>(`/v1/jobs/${encodeURIComponent(id)}/cancel`, {
    method: 'POST',
    signal,
  })
}

export async function replayJob(id: string, signal?: AbortSignal): Promise<ApiResponse<Job>> {
  assertUuid(id)
  return fetchJson<Job>(`/v1/jobs/${encodeURIComponent(id)}/replay`, {
    method: 'POST',
    signal,
  })
}

export function isJobStatus(value: string): value is JobStatus {
  return (JOB_STATUSES as readonly string[]).includes(value)
}
