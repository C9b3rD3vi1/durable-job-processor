import { Activity, DatabaseZap, ServerCog, TimerReset, TriangleAlert } from 'lucide-react'
import type { ReactElement } from 'react'
import { useMemo } from 'react'
import type { MetricsSourceResult } from '@/api/metrics'
import { EmptyState } from '@/components/common/empty-state'
import { MetricCard } from '@/components/common/metric-card'
import { PageHeader } from '@/components/common/page-header'
import { RefreshBadge } from '@/components/common/refresh-badge'
import { TableScrollArea } from '@/components/common/table-scroll-area'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useMetricsSources, useOperationalSnapshot } from '@/hooks'
import { formatMetricValue } from '@/lib/format'
import { finiteSamples, formatMetricLabels, parsePrometheusText } from '@/lib/prometheus'

const sourceToneClasses: Record<'ok' | 'error' | 'pending', string> = {
  ok: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  error: 'bg-rose-50 text-rose-700 ring-rose-200',
  pending: 'bg-amber-50 text-amber-700 ring-amber-200',
}

function sourceState(
  result: MetricsSourceResult | undefined,
  pending: boolean,
): { label: string; tone: 'ok' | 'error' | 'pending' } {
  if (pending || !result) return { label: 'Checking…', tone: 'pending' }
  return result.ok ? { label: 'Reachable', tone: 'ok' } : { label: 'Unavailable', tone: 'error' }
}

export function WorkersPage(): ReactElement {
  const metrics = useMetricsSources()
  const snapshot = useOperationalSnapshot(metrics.data)

  const activeSeries = useMemo(() => {
    const targets: Array<{ source: string; result: MetricsSourceResult | undefined }> = [
      { source: 'API metrics target', result: metrics.data?.api },
      { source: 'Worker metrics target', result: metrics.data?.worker },
    ]
    const rows: Array<{ source: string; labels: string; value: number }> = []
    for (const target of targets) {
      if (!target.result?.ok) continue
      const parsed = parsePrometheusText(target.result.text)
      for (const sample of finiteSamples(parsed, 'worker_active_count')) {
        rows.push({
          source: target.source,
          labels: formatMetricLabels(sample) || 'no labels',
          value: sample.value,
        })
      }
    }
    return rows
  }, [metrics.data])

  const apiState = sourceState(metrics.data?.api, metrics.isPending)
  const workerState = sourceState(metrics.data?.worker, metrics.isPending)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Workers"
        description="Aggregate worker and database-pool health from the configured Prometheus text targets."
        actions={
          <RefreshBadge
            isFetching={metrics.isFetching}
            lastSynced={
              metrics.dataUpdatedAt ? new Date(metrics.dataUpdatedAt).toISOString() : undefined
            }
            onRefresh={() => void metrics.refetch()}
          />
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Metrics target availability</CardTitle>
          <CardDescription>
            Only these configured targets are observed. No worker registry exists.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium">API metrics</p>
              <Badge variant="outline" className={sourceToneClasses[apiState.tone]}>
                {apiState.label}
              </Badge>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {metrics.data?.api.error ?? 'Prometheus text exposed by the API process.'}
            </p>
          </div>
          <div className="rounded-lg border p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium">Worker metrics</p>
              <Badge variant="outline" className={sourceToneClasses[workerState.tone]}>
                {workerState.label}
              </Badge>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {metrics.data?.worker.error ?? 'Prometheus text exposed by the worker process.'}
            </p>
          </div>
        </CardContent>
      </Card>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Worker health">
        <MetricCard
          label="Active handlers"
          value={formatMetricValue(snapshot.activeHandlers)}
          hint="worker_active_count • sum across targets"
          icon={<ServerCog className="h-4 w-4" aria-hidden="true" />}
          loading={metrics.isPending}
        />
        <MetricCard
          label="Heartbeat failures"
          value={formatMetricValue(snapshot.heartbeatFailures)}
          hint="cumulative counter across targets"
          icon={<Activity className="h-4 w-4" aria-hidden="true" />}
          loading={metrics.isPending}
        />
        <MetricCard
          label="Expired leases"
          value={formatMetricValue(snapshot.expiredLeases)}
          hint="cumulative counter across outcomes"
          icon={<TimerReset className="h-4 w-4" aria-hidden="true" />}
          loading={metrics.isPending}
        />
        <MetricCard
          label="DB wait count"
          value={formatMetricValue(snapshot.dbPoolWaitCount)}
          hint="cumulative waiters across targets"
          icon={<DatabaseZap className="h-4 w-4" aria-hidden="true" />}
          loading={metrics.isPending}
        />
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Database pools">
        <MetricCard
          label="DB pool in use"
          value={formatMetricValue(snapshot.dbPoolInUse)}
          hint="sum across configured process targets"
          icon={<DatabaseZap className="h-4 w-4" aria-hidden="true" />}
          loading={metrics.isPending}
        />
        <MetricCard
          label="DB pool idle"
          value={formatMetricValue(snapshot.dbPoolIdle)}
          hint="sum across configured process targets"
          icon={<DatabaseZap className="h-4 w-4" aria-hidden="true" />}
          loading={metrics.isPending}
        />
        <MetricCard
          label="DB pool max"
          value={formatMetricValue(snapshot.dbPoolMaxConns)}
          hint="maximum configured cap across process targets"
          icon={<DatabaseZap className="h-4 w-4" aria-hidden="true" />}
          loading={metrics.isPending}
        />
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Active handler samples</CardTitle>
          <CardDescription>
            Raw <code>worker_active_count</code> samples from reachable targets. Values are
            process-local and are not summed in this table.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {activeSeries.length === 0 ? (
            <EmptyState
              icon={<ServerCog className="h-6 w-6" aria-hidden="true" />}
              title="No active handler samples"
              description="The reachable exposition text did not include worker_active_count samples."
            />
          ) : (
            <TableScrollArea label="Active handler samples table">
              <table className="w-full min-w-[620px] text-sm">
                <thead>
                  <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th scope="col" className="py-2">
                      Target
                    </th>
                    <th scope="col" className="py-2">
                      Labels
                    </th>
                    <th scope="col" className="py-2">
                      Value
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {activeSeries.map((row, index) => (
                    <tr key={`${row.source}-${index}`} className="border-b last:border-0">
                      <td className="py-2">{row.source}</td>
                      <td className="py-2 font-mono text-xs text-muted-foreground">{row.labels}</td>
                      <td className="py-2 tabular-nums">{formatMetricValue(row.value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScrollArea>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Backend capabilities not exposed</CardTitle>
          <CardDescription>
            No worker-level operations are inferred from aggregate metrics.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>
              The API exposes no worker identity, worker registry, per-worker logs, or drain
              endpoint. This page cannot name or control individual workers.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
