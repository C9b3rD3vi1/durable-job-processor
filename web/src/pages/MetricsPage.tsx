import { FileText, Search, TriangleAlert } from 'lucide-react'
import type { ReactElement } from 'react'
import { useMemo, useState } from 'react'
import type { MetricsSourceResult } from '@/api/metrics'
import { EmptyState } from '@/components/common/empty-state'
import { MetricCard } from '@/components/common/metric-card'
import { PageHeader } from '@/components/common/page-header'
import { RefreshBadge } from '@/components/common/refresh-badge'
import { TableScrollArea } from '@/components/common/table-scroll-area'
import { Badge } from '@/components/ui/badge'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useMetricsSources } from '@/hooks'
import { formatMetricValue } from '@/lib/format'
import {
  buildMetricCatalog,
  formatMetricLabels,
  parsePrometheusText,
  type MetricCatalogEntry,
} from '@/lib/prometheus'

function MetricFamily({ entry }: { entry: MetricCatalogEntry }): ReactElement {
  return (
    <details className="group rounded-lg border">
      <summary className="cursor-pointer list-none px-4 py-3 marker:content-none">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-medium">{entry.name}</span>
              <Badge variant="outline">{entry.type}</Badge>
              <Badge variant="outline">{entry.samples.length} sample(s)</Badge>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {entry.help ?? 'No HELP line was present in this exposition.'}
            </p>
          </div>
          <span className="text-xs text-muted-foreground group-open:hidden">Expand</span>
        </div>
      </summary>
      <div className="border-t px-4 py-3">
        <p className="mb-3 font-mono text-xs text-muted-foreground">
          {entry.sampleNames.length > 0
            ? entry.sampleNames.join(' · ')
            : 'No sample series were exported for this metric.'}
        </p>
        {entry.samples.length === 0 ? null : (
          <TableScrollArea label={`${entry.name} samples table`}>
            <table className="w-full min-w-[520px] text-xs">
              <thead>
                <tr className="border-b text-left uppercase tracking-wide text-muted-foreground">
                  <th scope="col" className="py-2">
                    Sample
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
                {entry.samples.map((sample, index) => (
                  <tr key={`${sample.name}-${index}`} className="border-b last:border-0">
                    <td className="py-2 font-mono">{sample.name}</td>
                    <td className="py-2 font-mono text-muted-foreground">
                      {formatMetricLabels(sample) || '—'}
                    </td>
                    <td className="py-2 tabular-nums">{formatMetricValue(sample.value)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScrollArea>
        )}
      </div>
    </details>
  )
}

function MetricsSourcePanel({
  title,
  result,
  pending,
}: {
  title: string
  result: MetricsSourceResult | undefined
  pending: boolean
}): ReactElement {
  const [filter, setFilter] = useState('')
  const parsed = useMemo(() => parsePrometheusText(result?.text ?? ''), [result?.text])
  const catalog = useMemo(() => buildMetricCatalog(parsed), [parsed])
  const query = filter.trim().toLowerCase()
  const visible = catalog.filter((entry) => {
    if (!query) return true
    return (
      entry.name.toLowerCase().includes(query) ||
      (entry.help ?? '').toLowerCase().includes(query) ||
      entry.sampleNames.some((name) => name.toLowerCase().includes(query))
    )
  })

  if (pending) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }

  if (!result) {
    return (
      <EmptyState
        icon={<FileText className="h-6 w-6" aria-hidden="true" />}
        title="No metrics response"
        description="The metrics target has not returned exposition text yet."
      />
    )
  }

  if (!result.ok) {
    return (
      <div className="flex items-start gap-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-medium">{title} metrics unavailable</p>
          <p className="mt-1 text-xs">{result.error}</p>
        </div>
      </div>
    )
  }

  if (!result.text.trim()) {
    return (
      <EmptyState
        icon={<FileText className="h-6 w-6" aria-hidden="true" />}
        title="Empty exposition"
        description="The target returned HTTP 200 with no metric text."
      />
    )
  }

  return (
    <div className="space-y-5">
      <section className="grid gap-4 sm:grid-cols-3" aria-label={`${title} metric summary`}>
        <MetricCard label="Metric families" value={catalog.length.toLocaleString('en-US')} />
        <MetricCard label="Parsed samples" value={parsed.samples.length.toLocaleString('en-US')} />
        <MetricCard label="Metadata lines" value={parsed.metadata.size.toLocaleString('en-US')} />
      </section>

      <div className="relative max-w-sm">
        <Search
          className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          className="pl-9"
          aria-label={`Filter ${title} metric catalog`}
          placeholder="Filter by name, HELP or sample"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
        />
      </div>

      {visible.length === 0 ? (
        <EmptyState
          title="No matching metric families"
          description="No parsed HELP name, HELP text or sample name matches this local filter."
        />
      ) : (
        <div className="space-y-2">
          {visible.map((entry) => (
            <MetricFamily key={entry.name} entry={entry} />
          ))}
        </div>
      )}

      <details className="rounded-lg border">
        <summary className="cursor-pointer px-4 py-3 text-sm font-medium">
          Raw Prometheus text from {title}
        </summary>
        <pre className="max-h-96 overflow-auto border-t bg-muted/50 p-3 text-xs leading-relaxed">
          {result.text}
        </pre>
      </details>
    </div>
  )
}

export function MetricsPage(): ReactElement {
  const metrics = useMetricsSources()

  return (
    <div className="space-y-6">
      <PageHeader
        title="Metrics"
        description="Metric families, HELP/TYPE metadata and raw samples parsed from the real Prometheus text endpoints."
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
          <CardTitle>Reading these values</CardTitle>
          <CardDescription>
            Counter samples are cumulative; deltas are derived on the Overview page. Histogram
            families group the exported <code>_bucket</code>, <code>_sum</code> and{' '}
            <code>_count</code> samples under their base <code># TYPE</code> name. The backend
            exposes no JSON metrics API and no history query endpoint.
          </CardDescription>
        </CardHeader>
      </Card>

      <Tabs defaultValue="api">
        <TabsList aria-label="Metrics source">
          <TabsTrigger value="api">API metrics</TabsTrigger>
          <TabsTrigger value="worker">Worker metrics</TabsTrigger>
        </TabsList>
        <TabsContent value="api">
          <MetricsSourcePanel title="API" result={metrics.data?.api} pending={metrics.isPending} />
        </TabsContent>
        <TabsContent value="worker">
          <MetricsSourcePanel
            title="Worker"
            result={metrics.data?.worker}
            pending={metrics.isPending}
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}
