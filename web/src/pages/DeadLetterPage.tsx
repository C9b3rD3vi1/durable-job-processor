import { ArrowLeft, ArrowRight, Inbox } from 'lucide-react'
import type { ReactElement } from 'react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { Job } from '@/api/types'
import { EmptyState } from '@/components/common/empty-state'
import { ErrorState } from '@/components/common/error-state'
import { PageHeader } from '@/components/common/page-header'
import { RefreshBadge } from '@/components/common/refresh-badge'
import { TableScrollArea } from '@/components/common/table-scroll-area'
import { TruncatedText } from '@/components/common/truncated-text'
import {
  JobOperationButtons,
  JobOperationDialog,
  type JobOperationKind,
} from '@/components/jobs/job-operations'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useJobs } from '@/hooks'
import { formatDateTime } from '@/lib/format'

export function DeadLetterPage(): ReactElement {
  const [cursor, setCursor] = useState<string | undefined>()
  const [history, setHistory] = useState<Array<string | undefined>>([])
  const [operation, setOperation] = useState<{
    job: Job
    kind: JobOperationKind
  } | null>(null)
  const jobs = useJobs({ status: 'dead', limit: 50, cursor })
  const rows = jobs.data?.jobs ?? []

  function nextPage(): void {
    const nextCursor = jobs.data?.next_cursor
    if (!nextCursor) return
    setHistory((existing) => [...existing, cursor])
    setCursor(nextCursor)
  }

  function previousPage(): void {
    if (history.length === 0) return
    const previous = history[history.length - 1]
    setHistory((existing) => existing.slice(0, -1))
    setCursor(previous)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dead-letter jobs"
        description="Dead jobs from GET /v1/jobs?status=dead. Replay is offered here for every visible dead job, but the server alone decides whether the API key has the operator role."
        actions={
          <RefreshBadge
            isFetching={jobs.isFetching}
            lastSynced={jobs.dataUpdatedAt ? new Date(jobs.dataUpdatedAt).toISOString() : undefined}
            onRefresh={() => void jobs.refetch()}
          />
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Replay rules enforced by the backend</CardTitle>
          <CardDescription>
            A replay returns 200 with status retry_wait only for dead jobs and operator keys. Other
            keys receive 403 forbidden; non-dead jobs receive 409 invalid_transition.
          </CardDescription>
        </CardHeader>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Dead jobs</CardTitle>
          <CardDescription>
            Cursor-paginated with the implemented status filter. No total count is available.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {jobs.isPending ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, index) => (
                <Skeleton key={index} className="h-10 w-full" />
              ))}
            </div>
          ) : jobs.isError ? (
            <ErrorState error={jobs.error} onRetry={() => void jobs.refetch()} />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={<Inbox className="h-6 w-6" aria-hidden="true" />}
              title="No dead jobs on this page"
              description="The API returned no records for status=dead with the current cursor."
            />
          ) : (
            <TableScrollArea label="Dead jobs table">
              <table className="w-full min-w-[900px] text-sm">
                <thead>
                  <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th scope="col" className="py-2">
                      ID
                    </th>
                    <th scope="col" className="py-2">
                      Type
                    </th>
                    <th scope="col" className="py-2">
                      Attempts
                    </th>
                    <th scope="col" className="py-2">
                      Replays
                    </th>
                    <th scope="col" className="py-2">
                      Last error
                    </th>
                    <th scope="col" className="py-2">
                      Created
                    </th>
                    <th scope="col" className="py-2">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((job) => (
                    <tr key={job.id} className="border-b last:border-0">
                      <td className="py-2 font-mono text-xs">
                        <Link
                          className="hover:underline"
                          to={`/jobs/${job.id}`}
                          aria-label={`Job ${job.id}`}
                        >
                          {job.id.slice(0, 8)}
                        </Link>
                      </td>
                      <td className="py-2">{job.job_type}</td>
                      <td className="py-2 tabular-nums">
                        {job.attempts}/{job.max_attempts}
                      </td>
                      <td className="py-2 tabular-nums">{job.replay_count}</td>
                      <td className="max-w-xs py-2">
                        <TruncatedText value={job.last_error} />
                      </td>
                      <td className="py-2 text-muted-foreground">
                        {formatDateTime(job.created_at)}
                      </td>
                      <td className="py-2">
                        <JobOperationButtons
                          job={job}
                          compact
                          onOpen={(kind) => setOperation({ job, kind })}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScrollArea>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
            <p className="text-xs text-muted-foreground">
              Cursor page {history.length + 1} • {rows.length} row(s) loaded
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={previousPage}
                disabled={history.length === 0 || jobs.isFetching}
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={nextPage}
                disabled={!jobs.data?.next_cursor || jobs.isFetching}
              >
                Next
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {operation ? (
        <JobOperationDialog
          job={operation.job}
          kind={operation.kind}
          onClose={() => setOperation(null)}
        />
      ) : null}
    </div>
  )
}
