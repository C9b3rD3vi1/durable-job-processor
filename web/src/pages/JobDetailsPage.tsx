import { ArrowLeft } from 'lucide-react'
import type { ReactElement } from 'react'
import { Link, useParams } from 'react-router-dom'
import { EmptyState } from '@/components/common/empty-state'
import { ErrorState } from '@/components/common/error-state'
import { JsonViewer } from '@/components/common/json-viewer'
import { JobOperations } from '@/components/jobs/job-operations'
import { PageHeader } from '@/components/common/page-header'
import { RefreshBadge } from '@/components/common/refresh-badge'
import { StatusBadge } from '@/components/common/status-badge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useJob } from '@/hooks'
import { formatDateTime } from '@/lib/format'

function Field({
  label,
  value,
  mono = false,
}: {
  label: string
  value: string
  mono?: boolean
}): ReactElement {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className={`mt-1 break-words text-sm ${mono ? 'font-mono text-xs' : ''}`}>{value}</dd>
    </div>
  )
}

export function JobDetailsPage(): ReactElement {
  const { id } = useParams<{ id: string }>()
  const job = useJob(id)

  if (!id) {
    return (
      <ErrorState title="Invalid route" error={new Error('No job id was provided in the URL.')} />
    )
  }

  if (job.isPending) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }

  if (job.isError) {
    return <ErrorState error={job.error} onRetry={() => void job.refetch()} />
  }

  const record = job.data
  const attemptsPercent =
    record.max_attempts > 0
      ? Math.min(100, Math.round((record.attempts / record.max_attempts) * 100))
      : 0

  const events = [
    { label: 'Created', timestamp: record.created_at },
    { label: 'Scheduled run (run_at)', timestamp: record.run_at },
    { label: 'Started', timestamp: record.started_at },
    { label: 'Cancellation requested', timestamp: record.cancel_requested_at },
    { label: 'Replayed', timestamp: record.replayed_at },
    { label: 'Finished', timestamp: record.finished_at },
    { label: 'Last updated', timestamp: record.updated_at },
  ].filter((event): event is { label: string; timestamp: string } => Boolean(event.timestamp))

  return (
    <div className="space-y-6">
      <PageHeader
        title="Job details"
        description={record.id}
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link to="/jobs">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Jobs
              </Link>
            </Button>
            <RefreshBadge
              isFetching={job.isFetching}
              lastSynced={job.dataUpdatedAt ? new Date(job.dataUpdatedAt).toISOString() : undefined}
              onRefresh={() => void job.refetch()}
            />
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={record.status} />
        <Badge variant="outline">{record.job_type}</Badge>
        <Badge variant="outline" className="font-mono">
          tenant {record.tenant_id}
        </Badge>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Operations</CardTitle>
          <CardDescription>
            Cancel and replay are enforced by the backend. Replay is offered for dead jobs; the
            server decides whether the API key is an operator.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <JobOperations job={record} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Attempts</CardTitle>
          <CardDescription>
            The API exposes an aggregate attempt count, not per-attempt execution records.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between text-sm">
            <span className="tabular-nums">
              {record.attempts} / {record.max_attempts} attempts
            </span>
            <span className="text-muted-foreground">replay count: {record.replay_count}</span>
          </div>
          <div
            className="mt-3 h-2 w-full overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-valuenow={record.attempts}
            aria-valuemin={0}
            aria-valuemax={Math.max(record.max_attempts, 1)}
            aria-label="Attempts used"
          >
            <div className="h-full bg-indigo-500" style={{ width: `${attemptsPercent}%` }} />
          </div>
        </CardContent>
      </Card>

      {record.last_error ? (
        <Card className="border-rose-200">
          <CardHeader>
            <CardTitle className="text-rose-700">Last error</CardTitle>
            <CardDescription>Only the most recent error is exposed by the API.</CardDescription>
          </CardHeader>
          <CardContent>
            <pre className="whitespace-pre-wrap rounded-lg bg-rose-50 p-3 text-xs text-rose-800">
              {record.last_error}
            </pre>
          </CardContent>
        </Card>
      ) : null}

      <Tabs defaultValue="overview">
        <TabsList aria-label="Job detail sections">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="result">Result</TabsTrigger>
          <TabsTrigger value="timeline">Timeline</TabsTrigger>
          <TabsTrigger value="payload">Payload</TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <Card>
            <CardHeader>
              <CardTitle>Record fields</CardTitle>
              <CardDescription>Every field present in the public JobResponse.</CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-x-8 gap-y-5 md:grid-cols-2 xl:grid-cols-3">
                <Field label="ID" value={record.id} mono />
                <Field label="Tenant" value={record.tenant_id} mono />
                <Field label="Job type" value={record.job_type} />
                <Field label="Status" value={record.status} />
                <Field label="Priority" value={String(record.priority)} />
                <Field label="Run at" value={formatDateTime(record.run_at)} />
                <Field label="Attempts" value={`${record.attempts}/${record.max_attempts}`} />
                <Field label="Replay count" value={String(record.replay_count)} />
                <Field label="Replayed by" value={record.replayed_by ?? '—'} />
                <Field label="Created" value={formatDateTime(record.created_at)} />
                <Field label="Updated" value={formatDateTime(record.updated_at)} />
                <Field label="Started" value={formatDateTime(record.started_at)} />
                <Field label="Finished" value={formatDateTime(record.finished_at)} />
                <Field label="Replayed at" value={formatDateTime(record.replayed_at)} />
                <Field
                  label="Cancel requested at"
                  value={formatDateTime(record.cancel_requested_at)}
                />
                <Field label="Last error" value={record.last_error ?? '—'} />
              </dl>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="result">
          {record.result === undefined ? (
            <EmptyState
              title="No result recorded"
              description="The result field is omitted until a worker records a successful outcome."
            />
          ) : (
            <JsonViewer value={record.result} />
          )}
        </TabsContent>

        <TabsContent value="timeline">
          <Card>
            <CardHeader>
              <CardTitle>Derived timeline</CardTitle>
              <CardDescription>
                Built from timestamps in JobResponse; this is not a server event log.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ol className="space-y-4">
                {events.map((event) => (
                  <li key={event.label} className="flex gap-3 text-sm">
                    <span
                      className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-indigo-500"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="font-medium">{event.label}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatDateTime(event.timestamp)}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="payload">
          <EmptyState
            title="Payload is not available"
            description="GET /v1/jobs/{id} deliberately omits payload. A redacted payload view requires a new backend endpoint and is not fabricated here."
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}
