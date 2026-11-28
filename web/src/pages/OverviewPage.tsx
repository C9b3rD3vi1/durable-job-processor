import {
  Activity,
  CircleCheck,
  Clock3,
  DatabaseZap,
  Layers3,
  LoaderCircle,
  ServerCog,
  Timer,
  TriangleAlert,
} from 'lucide-react'
import type { ReactElement } from 'react'
import { Link } from 'react-router-dom'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { EmptyState } from '@/components/common/empty-state'
import { ErrorState } from '@/components/common/error-state'
import { MetricCard } from '@/components/common/metric-card'
import { PageHeader } from '@/components/common/page-header'
import { RefreshBadge } from '@/components/common/refresh-badge'
import { StatusBadge } from '@/components/common/status-badge'
import { TableScrollArea } from '@/components/common/table-scroll-area'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { JOB_STATUSES, type JobStatus } from '@/api/types'
import {
  useMetricsSources,
  useOperationalSnapshot,
  useOverviewStats,
  useThroughputSeries,
} from '@/hooks'
import { formatCount, formatDateTime, formatDurationSeconds, formatRelativeAge } from '@/lib/format'
import { STATUS_LABELS } from '@/lib/status'

const chartTooltipStyle = {
  borderRadius: 8,
  border: '1px solid hsl(var(--border))',
  fontSize: 12,
}

function OverviewSkeleton(): ReactElement {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Card key={index} className="p-5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="mt-4 h-8 w-16" />
            <Skeleton className="mt-3 h-3 w-32" />
          </Card>
        ))}
      </div>
      <Card className="h-80 p-5">
        <Skeleton className="h-full w-full" />
      </Card>
    </div>
  )
}

function MetricsUnavailable({ message }: { message: string }): ReactElement {
  return (
    <div className="mb-4 flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
      <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <p>{message}</p>
    </div>
  )
}

export function OverviewPage(): ReactElement {
  const overview = useOverviewStats()
  const metrics = useMetricsSources()
  const snapshot = useOperationalSnapshot(metrics.data)
  const throughput = useThroughputSeries(metrics.data, metrics.dataUpdatedAt)

  const counts = overview.data?.counts
  const showOverview = !overview.isError && Boolean(overview.data && counts)
  const pending = counts ? counts.queued.count + counts.retry_wait.count : 0
  const pendingPartial = counts ? counts.queued.partial || counts.retry_wait.partial : false

  const statusData = counts
    ? JOB_STATUSES.map((status) => ({
        status: STATUS_LABELS[status],
        count: counts[status].count,
        partial: counts[status].partial,
      }))
    : []

  const metricsFailed =
    metrics.data && (!metrics.data.api.ok || !metrics.data.worker.ok)
      ? [!metrics.data.api.ok && 'API metrics', !metrics.data.worker.ok && 'worker metrics']
          .filter(Boolean)
          .join(' and ')
      : ''

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        description="Current operational state derived from the job API and the real Prometheus metrics listeners."
        actions={
          <RefreshBadge
            isFetching={overview.isFetching || metrics.isFetching}
            lastSynced={overview.data?.sampledAt}
            onRefresh={() => {
              void overview.refetch()
              void metrics.refetch()
            }}
          />
        }
      />

      {overview.isPending ? <OverviewSkeleton /> : null}
      {overview.isError ? (
        <ErrorState error={overview.error} onRetry={() => void overview.refetch()} />
      ) : null}

      {showOverview && counts && overview.data ? (
        <>
          <section
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
            aria-label="Job status snapshot"
          >
            <MetricCard
              label="Pending"
              value={formatCount(pending, pendingPartial)}
              hint="queued + retry_wait • first page per status"
              icon={<Clock3 className="h-4 w-4" aria-hidden="true" />}
            />
            <MetricCard
              label="Running"
              value={formatCount(counts.running.count, counts.running.partial)}
              hint="first page of status=running"
              icon={<LoaderCircle className="h-4 w-4" aria-hidden="true" />}
            />
            <MetricCard
              label="Completed"
              value={formatCount(counts.succeeded.count, counts.succeeded.partial)}
              hint="succeeded • first page of status=succeeded"
              icon={<CircleCheck className="h-4 w-4" aria-hidden="true" />}
            />
            <MetricCard
              label="Failed / dead"
              value={formatCount(counts.dead.count, counts.dead.partial)}
              hint="dead • first page of status=dead"
              icon={<TriangleAlert className="h-4 w-4" aria-hidden="true" />}
            />
          </section>

          <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
            <Badge variant="outline">
              retry_wait: {formatCount(counts.retry_wait.count, counts.retry_wait.partial)}
            </Badge>
            <Badge variant="outline">
              cancelled: {formatCount(counts.cancelled.count, counts.cancelled.partial)}
            </Badge>
            <Badge variant="outline">snapshot: {formatDateTime(overview.data.sampledAt)}</Badge>
            <span>≥ means more pages exist; counts are lower bounds from up to 100 jobs.</span>
          </div>

          <section className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Status distribution</CardTitle>
                <CardDescription>
                  Lower bounds from the first status-filtered page (up to 100); not cumulative
                  counters.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={statusData} margin={{ top: 8, right: 8, bottom: 8, left: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis
                        dataKey="status"
                        fontSize={11}
                        interval={0}
                        angle={-15}
                        textAnchor="end"
                        height={50}
                      />
                      <YAxis allowDecimals={false} fontSize={11} />
                      <Tooltip
                        contentStyle={chartTooltipStyle}
                        cursor={{ fill: 'rgba(99,102,241,0.06)' }}
                      />
                      <Bar dataKey="count" fill="#6366f1" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Observed throughput</CardTitle>
                <CardDescription>
                  Deltas between real cumulative counters across polling intervals.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {throughput.length < 2 ? (
                  <EmptyState
                    icon={<Activity className="h-6 w-6" aria-hidden="true" />}
                    title="Collecting samples"
                    description="A throughput point appears after the second metrics poll. No historical values are synthesized."
                  />
                ) : (
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart
                        data={throughput}
                        margin={{ top: 8, right: 8, bottom: 8, left: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis
                          dataKey="time"
                          fontSize={11}
                          tickFormatter={(value: string) =>
                            new Date(value).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          }
                          minTickGap={28}
                        />
                        <YAxis allowDecimals={false} fontSize={11} />
                        <Tooltip contentStyle={chartTooltipStyle} />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Line type="monotone" dataKey="submitted" stroke="#6366f1" dot={false} />
                        <Line type="monotone" dataKey="completed" stroke="#10b981" dot={false} />
                        <Line type="monotone" dataKey="failed" stroke="#f43f5e" dot={false} />
                        <Line type="monotone" dataKey="dead" stroke="#e11d48" dot={false} />
                        <Line type="monotone" dataKey="replayed" stroke="#0ea5e9" dot={false} />
                        <Line type="monotone" dataKey="cancelled" stroke="#94a3b8" dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>
          </section>
        </>
      ) : null}

      <section className="space-y-4">
        <div>
          <h2 className="text-base font-semibold">Queue and worker health</h2>
          <p className="text-sm text-muted-foreground">
            Worker metrics are process-local; values are derived from the configured metrics
            targets.
          </p>
        </div>
        {metricsFailed ? (
          <MetricsUnavailable
            message={`Unable to read ${metricsFailed}. Remaining values come from available targets only.`}
          />
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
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
            label="Active handlers"
            value={
              snapshot.activeHandlers === null
                ? '—'
                : Math.round(snapshot.activeHandlers).toLocaleString('en-US')
            }
            hint="worker_active_count • sum of configured targets"
            icon={<ServerCog className="h-4 w-4" aria-hidden="true" />}
            loading={metrics.isPending}
          />
          <MetricCard
            label="Heartbeat failures"
            value={
              snapshot.heartbeatFailures === null
                ? '—'
                : Math.round(snapshot.heartbeatFailures).toLocaleString('en-US')
            }
            hint="cumulative counter"
            icon={<Activity className="h-4 w-4" aria-hidden="true" />}
            loading={metrics.isPending}
          />
          <MetricCard
            label="Expired leases"
            value={
              snapshot.expiredLeases === null
                ? '—'
                : Math.round(snapshot.expiredLeases).toLocaleString('en-US')
            }
            hint="cumulative counter across outcomes"
            icon={<DatabaseZap className="h-4 w-4" aria-hidden="true" />}
            loading={metrics.isPending}
          />
          <MetricCard
            label="DB pool in use"
            value={
              snapshot.dbPoolInUse === null
                ? '—'
                : Math.round(snapshot.dbPoolInUse).toLocaleString('en-US')
            }
            hint="sum across configured process targets"
            icon={<DatabaseZap className="h-4 w-4" aria-hidden="true" />}
            loading={metrics.isPending}
          />
        </div>
      </section>

      {overview.isError ? null : (
        <Card>
          <CardHeader>
            <CardTitle>Recent activity</CardTitle>
            <CardDescription>Newest jobs from GET /v1/jobs; no fabricated records.</CardDescription>
          </CardHeader>
          <CardContent>
            {overview.isPending ? (
              <div className="space-y-2">
                {Array.from({ length: 5 }).map((_, index) => (
                  <Skeleton key={index} className="h-10 w-full" />
                ))}
              </div>
            ) : overview.data?.recentJobs.length ? (
              <TableScrollArea label="Recent activity table">
                <table className="w-full min-w-[640px] text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                      <th scope="col" className="py-2">
                        Job
                      </th>
                      <th scope="col" className="py-2">
                        Type
                      </th>
                      <th scope="col" className="py-2">
                        Status
                      </th>
                      <th scope="col" className="py-2">
                        Attempts
                      </th>
                      <th scope="col" className="py-2">
                        Created
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.data.recentJobs.map((job) => (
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
                        <td className="py-2">
                          <StatusBadge status={job.status as JobStatus} />
                        </td>
                        <td className="py-2 tabular-nums">
                          {job.attempts}/{job.max_attempts}
                        </td>
                        <td className="py-2 text-muted-foreground">
                          {formatRelativeAge(job.created_at)} ago
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableScrollArea>
            ) : (
              <EmptyState
                title="No jobs yet"
                description="Job activity appears here after the API returns records."
              />
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
