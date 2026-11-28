import { History, Info, Trash2 } from 'lucide-react'
import type { ReactElement } from 'react'
import { Link } from 'react-router-dom'
import { JOB_STATUSES, type JobStatus } from '@/api/types'
import { EmptyState } from '@/components/common/empty-state'
import { PageHeader } from '@/components/common/page-header'
import { StatusBadge } from '@/components/common/status-badge'
import { TableScrollArea } from '@/components/common/table-scroll-area'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { clearSessionActivity, useSessionActivity, type SessionActivityEvent } from '@/hooks'
import { formatDateTime } from '@/lib/format'

function isJobStatus(value: string | null): value is JobStatus {
  return value !== null && (JOB_STATUSES as readonly string[]).includes(value)
}

function OutcomeBadge({ event }: { event: SessionActivityEvent }): ReactElement {
  return (
    <Badge
      variant="outline"
      className={
        event.outcome === 'success'
          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
          : 'border-rose-200 bg-rose-50 text-rose-700'
      }
    >
      {event.outcome === 'success' ? 'Response' : 'Rejected'}
    </Badge>
  )
}

export function AuditLogsPage(): ReactElement {
  const events = useSessionActivity()

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit logs"
        description="Local activity recorded from cancel and replay responses in this browser session. This is not a server audit history."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={clearSessionActivity}
            disabled={events.length === 0}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Clear local activity
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Scope and provenance</CardTitle>
          <CardDescription>
            Each row comes from an HTTP response to a mutation made in this browser. No server audit
            endpoint exists. <code>JobResponse</code> now includes <code>replayed_by</code> on
            replayed records, but this session log does not fetch history from the backend, so no
            actor is inferred.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-start gap-3 rounded-lg border bg-muted/40 p-3 text-sm">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <p className="text-muted-foreground">
              Browser receipt times are client metadata. Status codes, returned job status,{' '}
              <code>Cancel-Requested</code> handling and error codes are taken from the actual
              response.
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Session activity</CardTitle>
          <CardDescription>
            {events.length === 0
              ? 'No cancel or replay responses have been recorded yet.'
              : `${events.length} response event(s) recorded in this browser session.`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {events.length === 0 ? (
            <EmptyState
              icon={<History className="h-6 w-6" aria-hidden="true" />}
              title="No local activity"
              description="Open a job and perform a cancel or replay operation; only the real response will be recorded here."
            />
          ) : (
            <TableScrollArea label="Session activity table">
              <table className="w-full min-w-[940px] text-sm">
                <thead>
                  <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th scope="col" className="py-2">
                      Recorded
                    </th>
                    <th scope="col" className="py-2">
                      Action
                    </th>
                    <th scope="col" className="py-2">
                      Job
                    </th>
                    <th scope="col" className="py-2">
                      Type
                    </th>
                    <th scope="col" className="py-2">
                      Response
                    </th>
                    <th scope="col" className="py-2">
                      Observed status
                    </th>
                    <th scope="col" className="py-2">
                      Detail
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {events.map((event) => (
                    <tr key={event.id} className="border-b last:border-0">
                      <td className="py-2 text-muted-foreground">
                        {formatDateTime(event.recordedAt)}
                      </td>
                      <td className="py-2 capitalize">{event.action}</td>
                      <td className="py-2 font-mono text-xs">
                        <Link
                          className="hover:underline"
                          to={`/jobs/${event.jobId}`}
                          aria-label={`Job ${event.jobId}`}
                        >
                          {event.jobId.slice(0, 8)}
                        </Link>
                      </td>
                      <td className="py-2">{event.jobType ?? '—'}</td>
                      <td className="py-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <OutcomeBadge event={event} />
                          <span className="tabular-nums">HTTP {event.httpStatus}</span>
                        </div>
                      </td>
                      <td className="py-2">
                        {isJobStatus(event.observedStatus) ? (
                          <StatusBadge status={event.observedStatus} />
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="max-w-xs py-2 text-xs text-muted-foreground">
                        {event.outcome === 'success' ? (
                          <>
                            {event.action === 'cancel' && event.cancelRequested
                              ? 'Cancel-Requested: true'
                              : 'Completed from response'}
                          </>
                        ) : (
                          `${event.errorCode ?? 'error'}: ${event.message ?? 'No message'}`
                        )}
                      </td>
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
          <CardTitle>Not available from the backend</CardTitle>
          <CardDescription>These audit capabilities are not simulated.</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="list-disc space-y-2 pl-5 text-sm text-muted-foreground">
            <li>No server-side audit event listing endpoint.</li>
            <li>No operator identity or API-key identity in job responses.</li>
            <li>No per-attempt execution history.</li>
          </ul>
        </CardContent>
      </Card>
    </div>
  )
}
