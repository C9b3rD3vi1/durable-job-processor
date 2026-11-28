import { Activity, Link2, Settings2, Trash2 } from 'lucide-react'
import type { ReactElement } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '@/api/client'
import { PageHeader } from '@/components/common/page-header'
import { RefreshBadge } from '@/components/common/refresh-badge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  POLLING_MODE_DETAILS,
  POLLING_MODES,
  clearSessionActivity,
  resetPollingSettings,
  setPollingMode,
  useLiveness,
  useMetricsSources,
  usePollingSettings,
  useReadiness,
} from '@/hooks'
import { cn } from '@/lib/utils'

function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    return `${error.code} (${error.status}): ${error.message}`
  }
  return error instanceof Error ? error.message : 'Unknown error'
}

function StatusRow({
  label,
  detail,
  healthy,
}: {
  label: string
  detail: string
  healthy: boolean
}): ReactElement {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b py-3 last:border-0">
      <div>
        <p className="text-sm font-medium">{label}</p>
        <p className="mt-0.5 break-words text-xs text-muted-foreground">{detail}</p>
      </div>
      <Badge
        variant="outline"
        className={cn(
          healthy
            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
            : 'border-amber-200 bg-amber-50 text-amber-700',
        )}
      >
        {healthy ? 'OK' : 'Check'}
      </Badge>
    </div>
  )
}

export function SettingsPage(): ReactElement {
  const settings = usePollingSettings()
  const liveness = useLiveness()
  const readiness = useReadiness()
  const metrics = useMetricsSources()

  const liveDetail = liveness.isPending
    ? 'Checking…'
    : liveness.isError
      ? describeError(liveness.error)
      : `status: ${liveness.data?.status ?? 'unknown'}`
  const readyDetail = readiness.isPending
    ? 'Checking…'
    : readiness.isError
      ? describeError(readiness.error)
      : `status: ${readiness.data?.status ?? 'unknown'}`

  const apiMetricsDetail = metrics.isPending
    ? 'Checking…'
    : metrics.isError
      ? describeError(metrics.error)
      : !metrics.data
        ? 'No response'
        : metrics.data.api.ok
          ? 'HTTP 200 Prometheus text received'
          : (metrics.data.api.error ?? 'Request failed without an error detail')
  const workerMetricsDetail = metrics.isPending
    ? 'Checking…'
    : metrics.isError
      ? describeError(metrics.error)
      : !metrics.data
        ? 'No response'
        : metrics.data.worker.ok
          ? 'HTTP 200 Prometheus text received'
          : (metrics.data.worker.error ?? 'Request failed without an error detail')

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Browser-local preferences and observed connection state. The backend exposes no settings or identity API."
        actions={
          <RefreshBadge
            isFetching={liveness.isFetching || readiness.isFetching || metrics.isFetching}
            lastSynced={
              liveness.dataUpdatedAt ? new Date(liveness.dataUpdatedAt).toISOString() : undefined
            }
            onRefresh={() => {
              void liveness.refetch()
              void readiness.refetch()
              void metrics.refetch()
            }}
          />
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Refresh cadence</CardTitle>
            <CardDescription>
              Stored only in this browser under <code>djp.polling.mode</code>. Hidden tabs never
              poll automatically.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <fieldset className="space-y-2" aria-label="Refresh cadence">
              {POLLING_MODES.map((mode) => (
                <label
                  key={mode}
                  className={cn(
                    'flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors',
                    settings.mode === mode ? 'border-primary bg-primary/5' : 'hover:bg-muted/50',
                  )}
                >
                  <input
                    className="mt-1"
                    type="radio"
                    name="polling-mode"
                    value={mode}
                    checked={settings.mode === mode}
                    onChange={() => setPollingMode(mode)}
                  />
                  <span>
                    <span className="block text-sm font-medium">
                      {POLLING_MODE_DETAILS[mode].label}
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {POLLING_MODE_DETAILS[mode].description}
                    </span>
                  </span>
                </label>
              ))}
            </fieldset>
            <Button
              className="mt-4"
              variant="outline"
              size="sm"
              onClick={resetPollingSettings}
              disabled={settings.mode === 'default'}
            >
              <Settings2 className="h-4 w-4" aria-hidden="true" />
              Reset to default
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Connection state</CardTitle>
            <CardDescription>
              Observed through same-origin proxy paths on the last request cycle.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <StatusRow label="GET /health/live" detail={liveDetail} healthy={liveness.isSuccess} />
            <StatusRow
              label="GET /health/ready"
              detail={readyDetail}
              healthy={readiness.isSuccess}
            />
            <StatusRow
              label="/api-metrics/api/metrics"
              detail={apiMetricsDetail}
              healthy={Boolean(metrics.data?.api.ok)}
            />
            <StatusRow
              label="/api-metrics/worker/metrics"
              detail={workerMetricsDetail}
              healthy={Boolean(metrics.data?.worker.ok)}
            />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Authentication boundary</CardTitle>
          <CardDescription>
            API and metrics bearer tokens are injected by the Vite/reverse proxy and never enter
            client JavaScript or browser storage.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="flex items-start gap-3 rounded-lg border p-3">
            <Link2 className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm text-muted-foreground">
              The browser only calls same-origin paths. Tenant selection and role decisions are made
              by the server from the injected key.
            </p>
          </div>
          <div className="flex items-start gap-3 rounded-lg border p-3">
            <Activity
              className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <p className="text-sm text-muted-foreground">
              Client keys are not trusted for replay. The UI offers the action and reports the
              server’s 200, 403 or 409 response.
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Local session activity</CardTitle>
          <CardDescription>
            Cancel/replay response history is stored in session storage, not on the server.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            Review or clear the activity recorded from real mutation responses in this tab.
          </p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link to="/audit-logs">Review activity</Link>
            </Button>
            <Button variant="outline" size="sm" onClick={clearSessionActivity}>
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Clear
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Backend capabilities not exposed</CardTitle>
          <CardDescription>
            Preferences cannot be saved to a server because no API exists.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="list-disc space-y-2 pl-5 text-sm text-muted-foreground">
            <li>No settings API or authenticated identity endpoint.</li>
            <li>No API-key creation, rotation or revocation endpoint.</li>
            <li>No CORS support; same-origin proxying is required.</li>
            <li>No server-side audit history endpoint.</li>
          </ul>
        </CardContent>
      </Card>
    </div>
  )
}
