import { ArrowLeft, ArrowRight, Inbox, Info, Layers3, Timer, TriangleAlert } from 'lucide-react'
import type { ReactElement } from 'react'
import { useMemo, useState } from 'react'
import { JOB_STATUSES, type Job, type JobStatus } from '@/api/types'
import { EmptyState } from '@/components/common/empty-state'
import { ErrorState } from '@/components/common/error-state'
import { MetricCard } from '@/components/common/metric-card'
import { PageHeader } from '@/components/common/page-header'
import { RefreshBadge } from '@/components/common/refresh-badge'
import { TableScrollArea } from '@/components/common/table-scroll-area'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { useJobs, useMetricsSources, useOperationalSnapshot } from '@/hooks'
import { formatDurationSeconds } from '@/lib/format'
import { STATUS_LABELS } from '@/lib/status'

type StatusFilter = JobStatus | 'all'

const EMPTY_JOBS: Job[] = []

export function QueuesPage(): ReactElement {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [cursor, setCursor] = useState<string | undefined>()
  const [history, setHistory] = useState<Array<string | undefined>>([])

  const jobs = useJobs({
    status: statusFilter === 'all' ? undefined : statusFilter,
    limit: 100,
    cursor,
  })
  const metrics = useMetricsSources()
  const snapshot = useOperationalSnapshot(metrics.data)
  const rows = jobs.isError ? EMPTY_JOBS : (jobs.data?.jobs ?? EMPTY_JOBS)

  const observedTypes = useMemo(() => {
    const counts = new Map<string, number>()
    for (const job of rows) {
      counts.set(job.job_type, (counts.get(job.job_type) ?? 0) + 1)
    }
    return [...counts.entries()].sort(([left], [right]) => left.localeCompare(right))
  }, [rows])

  const failedSources =
    metrics.data && (!metrics.data.api.ok || !metrics.data.worker.ok)
      ? [!metrics.data.api.ok && 'API', !metrics.data.worker.ok && 'worker']
          .filter(Boolean)
          .join(' and ')
      : ''

  const syncedAt = Math.max(jobs.dataUpdatedAt || 0, metrics.dataUpdatedAt || 0)

  function changeStatus(next: StatusFilter): void {
    setStatusFilter(next)
    setCursor(undefined)
    setHistory([])
  }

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
        title="Queues"
        description="Shared queue gauges from worker Prometheus targets and job types observed in real API list pages."
        actions={
          <RefreshBadge
            isFetching={jobs.isFetching || metrics.isFetching}
            lastSynced={syncedAt ? new Date(syncedAt).toISOString() : undefined}
            onRefresh={() => {
              void jobs.refetch()
              void metrics.refetch()
            }}
          />
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>What the gauges mean</CardTitle>
          <CardDescription>
            The worker publishes these PostgreSQL-derived gauges every 15s. Every worker reads the
            same queue view, so shared values use the maximum across configured targets instead of a
            sum.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-start gap-3 rounded-lg border bg-muted/40 p-3 text-sm">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <p className="text-muted-foreground">
              Depth counts due <code>queued</code> and <code>retry_wait</code> jobs with attempts
              remaining that are not awaiting cancellation. Oldest due age is measured by the
              database clock and is zero when the queue is empty.
            </p>
          </div>
        </CardContent>
      </Card>

      {failedSources ? (
        <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            Unable to read {failedSources} metrics. Queue values come from available targets only.
          </p>
        </div>
      ) : null}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Queue gauges">
        <MetricCard
          label="Queue depth"
          value={
            snapshot.queueDepth === null
              ? '—'
              : Math.round(snapshot.queueDepth).toLocaleString('en-US')
          }
          hint="jobs_queue_depth • max across worker targets"
          icon={<Layers3 className="h-4 w-4" aria-hidden="true" />}
          loading={metrics.isPending}
        />
        <MetricCard
          label="Oldest due age"
          value={formatDurationSeconds(snapshot.oldestDueSeconds)}
          hint="jobs_oldest_due_seconds • max across worker targets"
          icon={<Timer className="h-4 w-4" aria-hidden="true" />}
          loading={metrics.isPending}
        />
        <MetricCard
          label="Observed job types"
          value={jobs.isError ? '—' : observedTypes.length.toLocaleString('en-US')}
          hint="unique types in the loaded API page"
          icon={<Inbox className="h-4 w-4" aria-hidden="true" />}
          loading={jobs.isPending}
        />
      </section>

      <Card>
        <CardHeader className="gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Observed job types</CardTitle>
            <CardDescription>
              Counts are scoped to the current cursor page of up to 100 jobs. The backend exposes no
              queue registry and no total count.
            </CardDescription>
          </div>
          <div className="w-full sm:w-48">
            <Select
              value={statusFilter}
              onValueChange={(value) => changeStatus(value as StatusFilter)}
            >
              <SelectTrigger aria-label="Queue status filter">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {JOB_STATUSES.map((status) => (
                  <SelectItem key={status} value={status}>
                    {STATUS_LABELS[status]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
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
          ) : observedTypes.length === 0 ? (
            <EmptyState
              icon={<Inbox className="h-6 w-6" aria-hidden="true" />}
              title="No job types observed"
              description="GET /v1/jobs returned no records for the current filter and cursor page."
            />
          ) : (
            <TableScrollArea label="Observed job types table">
              <table className="w-full min-w-[520px] text-sm">
                <thead>
                  <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th scope="col" className="py-2">
                      Job type
                    </th>
                    <th scope="col" className="py-2">
                      Rows in loaded page
                    </th>
                    <th scope="col" className="py-2">
                      Source
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {observedTypes.map(([type, count]) => (
                    <tr key={type} className="border-b last:border-0">
                      <td className="py-2 font-mono text-xs">{type}</td>
                      <td className="py-2 tabular-nums">{count}</td>
                      <td className="py-2">
                        <Badge variant="outline">GET /v1/jobs</Badge>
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

      <Card>
        <CardHeader>
          <CardTitle>Backend capabilities not exposed</CardTitle>
          <CardDescription>
            These controls are deliberately absent rather than simulated.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="list-disc space-y-2 pl-5 text-sm text-muted-foreground">
            <li>No queue registry endpoint, so queue names are only observed from job records.</li>
            <li>No pause or resume operations.</li>
            <li>No queue-level ordering controls beyond the API’s documented job type filter.</li>
          </ul>
        </CardContent>
      </Card>
    </div>
  )
}
