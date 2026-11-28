import { ArrowLeft, ArrowRight, Search } from 'lucide-react'
import type { FormEvent, ReactElement } from 'react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { JOB_STATUSES, type Job, type JobStatus, type ListJobsParams } from '@/api/types'
import { EmptyState } from '@/components/common/empty-state'
import { ErrorState } from '@/components/common/error-state'
import { PageHeader } from '@/components/common/page-header'
import {
  JobOperationButtons,
  JobOperationDialog,
  type JobOperationKind,
} from '@/components/jobs/job-operations'
import { RefreshBadge } from '@/components/common/refresh-badge'
import { TableScrollArea } from '@/components/common/table-scroll-area'
import { StatusBadge } from '@/components/common/status-badge'
import { TruncatedText } from '@/components/common/truncated-text'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { useJobs } from '@/hooks'
import { formatDateTime } from '@/lib/format'
import { STATUS_LABELS } from '@/lib/status'

interface DraftFilters {
  status: JobStatus | 'all'
  job_type: string
  created_after: string
  created_before: string
  limit: string
}

const initialDraft: DraftFilters = {
  status: 'all',
  job_type: '',
  created_after: '',
  created_before: '',
  limit: '50',
}

function isRfc3339(value: string): boolean {
  if (!value.trim()) return true
  return /T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value.trim()) && !Number.isNaN(Date.parse(value))
}

function toParams(draft: DraftFilters): ListJobsParams {
  const params: ListJobsParams = { limit: Number(draft.limit) }
  if (draft.status !== 'all') params.status = draft.status
  if (draft.job_type.trim()) params.job_type = draft.job_type.trim()
  if (draft.created_after.trim()) params.created_after = draft.created_after.trim()
  if (draft.created_before.trim()) params.created_before = draft.created_before.trim()
  return params
}

export function JobsPage(): ReactElement {
  const [draft, setDraft] = useState<DraftFilters>(initialDraft)
  const [applied, setApplied] = useState<ListJobsParams>({ limit: 50 })
  const [cursor, setCursor] = useState<string | undefined>()
  const [history, setHistory] = useState<Array<string | undefined>>([])
  const [loadedFilter, setLoadedFilter] = useState('')
  const [validationError, setValidationError] = useState<string | null>(null)
  const [operation, setOperation] = useState<{
    job: Job
    kind: JobOperationKind
  } | null>(null)

  const createdAfterInvalid = !isRfc3339(draft.created_after)
  const createdBeforeInvalid = !isRfc3339(draft.created_before)
  const rangeInvalid =
    !createdAfterInvalid &&
    !createdBeforeInvalid &&
    Boolean(draft.created_after.trim()) &&
    Boolean(draft.created_before.trim()) &&
    Date.parse(draft.created_after) > Date.parse(draft.created_before)

  const jobs = useJobs({ ...applied, cursor })
  const rows = jobs.data?.jobs ?? []
  const query = loadedFilter.trim().toLowerCase()
  const visibleRows = query
    ? rows.filter((job) =>
        [job.id, job.job_type, job.status, job.last_error ?? ''].some((value) =>
          value.toLowerCase().includes(query),
        ),
      )
    : rows

  function applyFilters(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    if (!isRfc3339(draft.created_after) || !isRfc3339(draft.created_before)) {
      setValidationError('created_after and created_before must be RFC3339 timestamps.')
      return
    }
    if (
      draft.created_after.trim() &&
      draft.created_before.trim() &&
      Date.parse(draft.created_after) > Date.parse(draft.created_before)
    ) {
      setValidationError('created_after must not be later than created_before.')
      return
    }
    setValidationError(null)
    setApplied(toParams(draft))
    setCursor(undefined)
    setHistory([])
    setLoadedFilter('')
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
        title="Jobs"
        description="Cursor-paginated jobs from GET /v1/jobs. Visibility is enforced server-side by the verified API key."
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
          <CardTitle>Filters</CardTitle>
          <CardDescription>
            Only filters implemented by the backend are shown. Job type is an exact match.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="grid gap-4 md:grid-cols-5" onSubmit={applyFilters}>
            <div className="space-y-1.5">
              <Label htmlFor="status">Status</Label>
              <Select
                value={draft.status}
                onValueChange={(value) =>
                  setDraft((current) => ({ ...current, status: value as JobStatus | 'all' }))
                }
              >
                <SelectTrigger id="status">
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
            <div className="space-y-1.5">
              <Label htmlFor="job_type">Job type</Label>
              <Input
                id="job_type"
                value={draft.job_type}
                placeholder="report.generate"
                onChange={(event) =>
                  setDraft((current) => ({ ...current, job_type: event.target.value }))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="created_after">Created after</Label>
              <Input
                id="created_after"
                value={draft.created_after}
                placeholder="2026-01-01T00:00:00Z"
                aria-invalid={createdAfterInvalid || rangeInvalid}
                aria-describedby={validationError ? 'filter-validation' : undefined}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, created_after: event.target.value }))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="created_before">Created before</Label>
              <Input
                id="created_before"
                value={draft.created_before}
                placeholder="2026-02-01T00:00:00Z"
                aria-invalid={createdBeforeInvalid || rangeInvalid}
                aria-describedby={validationError ? 'filter-validation' : undefined}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, created_before: event.target.value }))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="limit">Page size</Label>
              <Select
                value={draft.limit}
                onValueChange={(value) => setDraft((current) => ({ ...current, limit: value }))}
              >
                <SelectTrigger id="limit">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {['25', '50', '100'].map((size) => (
                    <SelectItem key={size} value={size}>
                      {size}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="md:col-span-5 flex flex-wrap items-center gap-3">
              <Button type="submit">Apply filters</Button>
              {validationError ? (
                <p id="filter-validation" className="text-sm text-rose-600" role="alert">
                  {validationError}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Timestamps must be RFC3339. No total count is available from the API.
                </p>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Job records</CardTitle>
          <CardDescription>
            Client-side filter below applies only to the loaded cursor page, not the whole tenant.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="mb-4 max-w-sm">
            <div className="relative">
              <Search
                className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                className="pl-9"
                value={loadedFilter}
                placeholder="Filter loaded jobs by id, type, status or error"
                aria-label="Filter loaded jobs"
                onChange={(event) => setLoadedFilter(event.target.value)}
              />
            </div>
          </div>

          {jobs.isPending ? (
            <div className="space-y-2">
              {Array.from({ length: 6 }).map((_, index) => (
                <Skeleton key={index} className="h-10 w-full" />
              ))}
            </div>
          ) : jobs.isError ? (
            <ErrorState error={jobs.error} onRetry={() => void jobs.refetch()} />
          ) : visibleRows.length === 0 ? (
            <EmptyState
              title={query ? 'No loaded rows match' : 'No jobs on this page'}
              description={
                query
                  ? 'This filter only searches the current cursor page. Clear it or apply backend filters.'
                  : 'The API returned an empty page for the current filters.'
              }
            />
          ) : (
            <TableScrollArea label="Job records table">
              <table className="w-full min-w-[1050px] text-sm">
                <thead>
                  <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th scope="col" className="py-2">
                      ID
                    </th>
                    <th scope="col" className="py-2">
                      Type
                    </th>
                    <th scope="col" className="py-2">
                      Status
                    </th>
                    <th scope="col" className="py-2">
                      Priority
                    </th>
                    <th scope="col" className="py-2">
                      Attempts
                    </th>
                    <th scope="col" className="py-2">
                      Created
                    </th>
                    <th scope="col" className="py-2">
                      Last error
                    </th>
                    <th scope="col" className="py-2">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((job) => (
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
                        <StatusBadge status={job.status} />
                      </td>
                      <td className="py-2 tabular-nums">{job.priority}</td>
                      <td className="py-2 tabular-nums">
                        {job.attempts}/{job.max_attempts}
                      </td>
                      <td className="py-2 text-muted-foreground">
                        {formatDateTime(job.created_at)}
                      </td>
                      <td className="max-w-xs py-2">
                        <TruncatedText value={job.last_error} />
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
