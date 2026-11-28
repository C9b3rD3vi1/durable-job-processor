import type { ReactElement } from 'react'
import { useState } from 'react'
import { ApiError } from '@/api/client'
import type { JobOperationResult } from '@/api/operations'
import type { Job } from '@/api/types'
import { OperationNoticeView, type OperationNotice } from '@/components/common/operation-notice'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useCancelJob, useReplayJob } from '@/hooks'
import { recordMutationActivity } from '@/hooks/sessionActivity'
import { STATUS_LABELS, isTerminalStatus } from '@/lib/status'
import { cn } from '@/lib/utils'

export type JobOperationKind = 'cancel' | 'replay'

export interface JobOperationsProps {
  job: Job
  compact?: boolean
}

export interface JobOperationButtonsProps extends JobOperationsProps {
  onOpen: (kind: JobOperationKind) => void
}

export interface JobOperationDialogProps {
  job: Job
  kind: JobOperationKind
  onClose: () => void
}

function successNotice(kind: JobOperationKind, result: JobOperationResult): OperationNotice {
  if (kind === 'cancel') {
    if (result.status === 202 || result.cancelRequested) {
      return {
        tone: 'warning',
        title: 'Cancellation requested',
        detail: `The server returned 202 with Cancel-Requested: true. ${STATUS_LABELS[result.job.status]} is still the current status; the worker finalizes the cancelled state.`,
      }
    }
    return {
      tone: 'success',
      title: 'Job cancelled',
      detail: `The server returned ${result.status}. Current status: ${STATUS_LABELS[result.job.status]}.`,
    }
  }

  return {
    tone: 'success',
    title: 'Replay accepted',
    detail: `The server returned ${result.status}. Current status: ${STATUS_LABELS[result.job.status]}; replay_count is ${result.job.replay_count}.`,
  }
}

function errorNotice(kind: JobOperationKind, error: unknown): OperationNotice {
  if (!(error instanceof ApiError)) {
    return {
      tone: 'error',
      title: 'Unexpected operation error',
      detail: error instanceof Error ? error.message : 'The request failed without an error code.',
    }
  }

  if (error.status === 403 && error.code === 'forbidden') {
    return {
      tone: 'error',
      title: 'Operator role required',
      detail:
        'The server rejected the replay. The browser does not know or trust the caller role; the backend enforces it.',
    }
  }

  if (error.status === 409 && error.code === 'invalid_transition') {
    return {
      tone: 'error',
      title: 'Transition rejected',
      detail:
        kind === 'cancel'
          ? 'Only queued, retry_wait and running jobs accept cancellation. Terminal jobs return 409.'
          : 'Only dead jobs can be replayed. The server returned 409 invalid_transition.',
    }
  }

  if (error.status === 404 && error.code === 'job_not_found') {
    return {
      tone: 'error',
      title: 'Job not visible',
      detail: 'The job does not exist in this tenant or is not accessible to this API key.',
    }
  }

  if (error.status === 429) {
    return {
      tone: 'error',
      title: 'Rate limited',
      detail: error.retryAfter
        ? `The server asked clients to retry after ${error.retryAfter} seconds.`
        : error.message,
    }
  }

  return {
    tone: 'error',
    title: `Request failed (${error.status})`,
    detail: `${error.code}: ${error.message}`,
  }
}

export function JobOperationButtons({
  job,
  compact = false,
  onOpen,
}: JobOperationButtonsProps): ReactElement {
  const canCancel = !isTerminalStatus(job.status)
  const canReplay = job.status === 'dead'

  if (!canCancel && !canReplay) {
    return <span className="text-xs text-muted-foreground">—</span>
  }

  return (
    <div className={cn('flex flex-wrap items-center gap-2', compact && 'gap-1')}>
      {canCancel ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-label={`Cancel job ${job.id}`}
          onClick={() => onOpen('cancel')}
        >
          Cancel
        </Button>
      ) : null}
      {canReplay ? (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          aria-label={`Replay job ${job.id}`}
          onClick={() => onOpen('replay')}
        >
          Replay
        </Button>
      ) : null}
    </div>
  )
}

export function JobOperationDialog({ job, kind, onClose }: JobOperationDialogProps): ReactElement {
  const [notice, setNotice] = useState<OperationNotice | null>(null)
  const cancelMutation = useCancelJob()
  const replayMutation = useReplayJob()
  const mutation = kind === 'cancel' ? cancelMutation : replayMutation

  async function confirm(): Promise<void> {
    try {
      const result =
        kind === 'cancel'
          ? await cancelMutation.mutateAsync(job.id)
          : await replayMutation.mutateAsync(job.id)
      recordMutationActivity({
        action: kind,
        jobId: result.job.id,
        jobType: result.job.job_type,
        httpStatus: result.status,
        observedStatus: result.job.status,
        cancelRequested: kind === 'cancel' && result.cancelRequested,
        outcome: 'success',
        errorCode: null,
        message: null,
      })
      setNotice(successNotice(kind, result))
    } catch (error) {
      if (error instanceof ApiError) {
        recordMutationActivity({
          action: kind,
          jobId: job.id,
          jobType: job.job_type,
          httpStatus: error.status,
          observedStatus: null,
          cancelRequested: false,
          outcome: 'error',
          errorCode: error.code,
          message: error.message,
        })
      }
      setNotice(errorNotice(kind, error))
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose()
      }}
    >
      <DialogContent>
        <DialogTitle>{kind === 'replay' ? 'Replay dead job' : 'Cancel job'}</DialogTitle>
        <DialogDescription>
          {kind === 'replay'
            ? 'Only dead jobs can be replayed and only an operator API key can perform this action. The server enforces the role; no role is read from the browser. A successful replay returns 200 with status retry_wait.'
            : 'Queued and retry_wait jobs are cancelled immediately. A running job receives a durable cancellation request and returns 202 with Cancel-Requested: true. Terminal jobs return 409.'}
        </DialogDescription>

        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border bg-muted/40 p-3 text-xs">
          <dt className="text-muted-foreground">Job</dt>
          <dd className="truncate font-mono">{job.id}</dd>
          <dt className="text-muted-foreground">Type</dt>
          <dd className="truncate">{job.job_type}</dd>
          <dt className="text-muted-foreground">Status</dt>
          <dd>{STATUS_LABELS[job.status]}</dd>
        </dl>

        {notice ? <OperationNoticeView notice={notice} /> : null}

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            {notice ? 'Done' : 'Close'}
          </Button>
          {notice ? null : (
            <Button
              type="button"
              variant={kind === 'replay' ? 'default' : 'destructive'}
              disabled={mutation.isPending}
              onClick={() => void confirm()}
            >
              {mutation.isPending
                ? 'Working…'
                : kind === 'replay'
                  ? 'Confirm replay'
                  : 'Confirm cancel'}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

export function JobOperations({ job, compact = false }: JobOperationsProps): ReactElement {
  const [kind, setKind] = useState<JobOperationKind | null>(null)

  return (
    <>
      <JobOperationButtons job={job} compact={compact} onOpen={(next) => setKind(next)} />
      {kind ? <JobOperationDialog job={job} kind={kind} onClose={() => setKind(null)} /> : null}
    </>
  )
}
