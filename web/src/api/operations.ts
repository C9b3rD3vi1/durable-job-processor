import { cancelJob, replayJob } from './jobs'
import type { Job } from './types'

export interface JobOperationResult {
  job: Job
  status: number
  cancelRequested: boolean
}

export async function requestCancelJob(id: string): Promise<JobOperationResult> {
  const response = await cancelJob(id)
  return {
    job: response.data,
    status: response.status,
    cancelRequested: response.headers.get('Cancel-Requested')?.toLowerCase() === 'true',
  }
}

export async function requestReplayJob(id: string): Promise<JobOperationResult> {
  const response = await replayJob(id)
  return {
    job: response.data,
    status: response.status,
    cancelRequested: false,
  }
}
