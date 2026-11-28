# API Integration Matrix

> **Superseded.** This is a historical pre-remediation comparison and includes findings that have since been fixed. Current API behavior is defined by backend source; implemented corrections are recorded in [`REMEDIATION_PLAN.md`](REMEDIATION_PLAN.md). Do not use this document as the present contract.

- Date: 2026-11-26
- Method: source-to-source comparison. Backend routes, DTOs, middleware, metric definitions, and job service behavior were treated as authoritative; frontend API modules and hooks were checked against them.
- Status legend:
  - **Source-verified**: request construction and response handling match backend source.
  - **UNVERIFIED**: live authenticated/live-valued behavior not exercised because tokens and DB URLs were unavailable.

## Base path resolution

| Concern | Frontend | Proxy | Backend listener |
|---|---|---|---|
| JSON API | `fetchJson()` prefixes `VITE_API_BASE_URL` (default `/api`) at `web/src/api/client.ts:62-65`; `resolveUrl()` joins base and path at `:44-48`. | `/api` → `DJP_API_ORIGIN`, strips `/api`, injects `DJP_API_TOKEN` (`web/vite.config.ts:43-48`). | API router, `cmd/api/main.go:92-99`. |
| API metrics | `fetchMetricsSources()` calls `/api/metrics` (`web/src/api/metrics.ts:23-28`); `fetchText()` prefixes `VITE_METRICS_BASE_URL` (default `/api-metrics`) at `web/src/api/client.ts:105-120`. | `/api-metrics/api` → `DJP_METRICS_API_ORIGIN`, strips prefix, injects `DJP_METRICS_TOKEN` (`web/vite.config.ts:28-36`). | API metrics listener, `cmd/api/main.go:101-119`. |
| Worker metrics | `fetchMetricsSources()` calls `/worker/metrics` (`web/src/api/metrics.ts:23-28`); same `fetchText()` base prefix. | `/api-metrics/worker` → `DJP_METRICS_WORKER_ORIGIN`, strips prefix, injects `DJP_METRICS_TOKEN` (`web/vite.config.ts:37-42`). | Worker metrics listener, `cmd/worker/main.go`. |
| Auth boundary | Browser sends no `Authorization` header; grep found no token storage in `web/src`. | `bearerProxy()` sets server-side bearer header (`web/vite.config.ts:7-15`). | `/v1/*` requires `Authorization: Bearer` (`internal/transport/http/middleware/auth.go:20-54`); metrics handler uses constant-time token compare (`internal/observability/metrics.go:370-377`). |

The specific metrics proxy keys precede `/api` because Vite matches the first matching prefix (`web/vite.config.ts:28-29`). No CORS support exists in the router (`internal/transport/http/router.go:133-139`).

## Endpoint matrix

| Frontend symbol | Browser request | Backend route | Auth / role | Frontend request shape | Backend success | Backend errors surfaced | Status |
|---|---|---|---|---|---|---|---|
| `getLiveness` (`web/src/api/health.ts:4-6`) | `GET /api/health/live` | `GET /health/live` (`router.go:101-103`) | Public | none | `200 {"status":"ok"}` | non-2xx mapped by `ApiError` | Source-verified; live unauthenticated smoke returned real 200. |
| `getReadiness` (`web/src/api/health.ts:8-10`) | `GET /api/health/ready` | `GET /health/ready` (`router.go:104-117`) | Public | none | `200 {"status":"ready"}` | `503 {"status":"unavailable"}` | Source-verified; live value `UNVERIFIED`. |
| `listJobs` (`web/src/api/jobs.ts:49-53`) | `GET /api/v1/jobs?…` | `GET /v1/jobs` (`router.go:94`; `handlers/jobs.go:135-191`) | Bearer; tenant from key | `status`, `job_type`, `created_after`, `created_before`, `limit`, `cursor` (`jobs.ts:20-47`) | `200 {jobs,next_cursor?}` (`dto/job.go:73-77`) | `401 authentication_required`, `400 invalid_query`, `404`, `429`, `500`; unknown codes fall back to `http_<status>` | Source-verified; authorized rows `UNVERIFIED`. |
| `getJob` (`web/src/api/jobs.ts:56-59`) | `GET /api/v1/jobs/{id}` | `GET /v1/jobs/{id}` (`router.go:95`; `handlers/jobs.go:112-133`) | Bearer; tenant-scoped | frontend regex-validates UUID before request (`jobs.ts:14-18`) | `200 JobResponse` | `400 invalid_job_id`, `404 job_not_found`, `500` | Source-verified; authorized detail `UNVERIFIED`. |
| `createJob` (`web/src/api/jobs.ts:61-77`) — **unused by UI** | `POST /api/v1/jobs` | `POST /v1/jobs` (`router.go:93`; `handlers/jobs.go:60-110`) | Bearer; tenant from key | `job_type`, `payload`, `scheduled_at?`, `priority?`, `max_attempts?`, optional `Idempotency-Key` (`types.ts:50-56`; `jobs.ts:66-75`) | `202` + `Location`; idempotent replay `200` + `Idempotent-Replayed: true` (`handlers/jobs.go:101-109`) | `400 invalid_json`/`invalid_job`/`invalid_argument`, `413 request_too_large`, `429 quota_exceeded`, `500` | Source-verified as API module only; no page calls it. See FE-005. |
| `cancelJob` / `requestCancelJob` (`web/src/api/jobs.ts:79-85`; `operations.ts:10-17`) | `POST /api/v1/jobs/{id}/cancel` | `POST /v1/jobs/{id}/cancel` (`router.go:96`; `handlers/jobs.go:193-230`) | Bearer; owner or operator | UUID prevalidated; no body | `200 JobResponse` immediate; `202 JobResponse` + `Cancel-Requested: true` cooperative (`handlers/jobs.go:224-229`) | `400 invalid_job_id`, `404 job_not_found`, `409 invalid_transition`, `500` | Source-verified; live mutation `UNVERIFIED`. |
| `replayJob` / `requestReplayJob` (`web/src/api/jobs.ts:87-93`; `operations.ts:19-26`) | `POST /api/v1/jobs/{id}/replay` | `POST /v1/jobs/{id}/replay` (`router.go:97-99`; `handlers/jobs.go:245-282`) | Bearer + **operator role enforced by backend** | UUID prevalidated; no body | `200 JobResponse` with updated `replay_count` and `retry_wait` status | `400 invalid_job_id`, `403 forbidden`, `404 job_not_found`, `409 invalid_transition`, `500` | Source-verified; browser does not infer role; live mutation `UNVERIFIED`. |
| `fetchMetricsSources` (`web/src/api/metrics.ts:23-28`) | `GET /api-metrics/api/metrics`, `GET /api-metrics/worker/metrics` | `GET /metrics` on separate API/worker listeners (`internal/observability/metrics.go:361-385`) | Metrics bearer token when configured | none | `200 text/plain; version=0.0.4; charset=utf-8` | `401 unauthorized`, `405 method_not_allowed` | Source-verified; real unauthenticated smoke returned 401; values `UNVERIFIED`. |
| Catch-all | none intentionally | `router.go:119-131` | n/a | n/a | n/a | `404 not_found` or `405 method_not_allowed` with `Allow` | Client falls back to `http_<status>` (`client.ts:78-87`). |

## DTO field matrix

`JobResponse` is defined at `internal/transport/http/dto/job.go:20-40`; frontend `Job` is at `web/src/api/types.ts:12-30`.

| Backend JSON field | Frontend field | Type / notes |
|---|---|---|
| `id` | `id` | UUID string; frontend validates before detail/cancel/replay paths. |
| `tenant_id` | `tenant_id` | UUID string; informational only, never sent as a request filter. |
| `job_type` | `job_type` | string. |
| `status` | `status` | one of the six backend statuses. |
| `priority` | `priority` | number. |
| `run_at` | `run_at` | timestamp string. |
| `attempts` | `attempts` | aggregate attempt count; no per-attempt history invented. |
| `max_attempts` | `max_attempts` | number. |
| `result?` | `result?: unknown` | rendered with `JsonViewer` as text. |
| `last_error?` | `last_error?: string` | rendered as text. |
| `replay_count` | `replay_count` | number. |
| `replayed_at?` | `replayed_at?: string` | timestamp string. |
| `cancel_requested_at?` | `cancel_requested_at?: string` | timestamp string. |
| `created_at` | `created_at` | timestamp string. |
| `updated_at` | `updated_at` | timestamp string. |
| `started_at?` | `started_at?: string` | timestamp string. |
| `finished_at?` | `finished_at?: string` | timestamp string. |

Intentionally absent from both backend response and frontend type: payload, idempotency key, lease token/expiry, creator key ID, actor identity, and `replayed_by`. The UI labels these gaps rather than filling them (`web/src/pages/JobDetailsPage.tsx:180-247`; `web/README.md:22,185-199`).

## Filter and pagination fidelity

| Parameter | Frontend | Backend | Result |
|---|---|---|---|
| `status` | enum guard against `JOB_STATUSES` (`web/src/api/jobs.ts:27-29`) | `domain.JobStatus.Valid()` (`handlers/jobs.go:149-156`) | Match. |
| `job_type` | trimmed, omitted when empty (`jobs.ts:34,40-44`) | trimmed (`handlers/jobs.go:143-147`) | Match. |
| `created_after` / `created_before` | RFC3339 check and impossible-range rejection before request (`web/src/pages/JobsPage.tsx:49-58`) | `time.Parse(time.RFC3339)` and range check (`handlers/jobs.go:158-170,232-243`) | Client UX matches backend validation; backend remains authoritative. |
| `limit` | frontend bounds 1–100 (`jobs.ts:11-12,21-26`) | `jobs.MaxListLimit = 100`, default 50 (`internal/jobs/list.go:16-20,51-54`) | Match. |
| `cursor` | trimmed and sent only when present (`jobs.ts:38,40-44`) | trimmed opaque cursor (`handlers/jobs.go:143-147`) | Match; no cursor construction by frontend. |
| totals | not requested or rendered | `ListJobsResponse` has only `jobs` and `next_cursor` (`dto/job.go:73-77`) | Match; no invented total. |

## Error envelope mapping

Backend errors use `{ "error": { "code": string, "message": string } }` (`internal/transport/http/dto/job.go:91-100`). The frontend validates that shape and throws `ApiError` with `status`, `code`, `headers`, and `Retry-After` (`web/src/api/client.ts:16-29,32-42,78-87`).

| Backend source | Codes observed | Frontend handling |
|---|---|---|
| `handlers/jobs.go:297-320` | `invalid_job`, `invalid_argument`, `job_not_found`, `quota_exceeded`, `invalid_transition`, `request_canceled`, `internal_error` | Rendered from `error.message`; `invalid_transition` and `job_not_found` shown explicitly in operation notices (`web/src/components/jobs/job-operations.tsx:77-105`). |
| `handlers/jobs.go:149-180` | `invalid_query` | Same envelope. |
| `handlers/jobs.go:69-77` | `invalid_json`, `request_too_large` | Same envelope. |
| `middleware/auth.go:26-47` | `auth_unavailable`, `authentication_required`, `invalid_api_key`, `internal_error` | Same envelope; real `401 authentication_required` observed through proxy. |
| `middleware/auth.go:58-64`; `handlers/jobs.go:253-255` | `forbidden` | Replay dialog states server decides role (`job-operations.tsx:199-202`). |
| `router.go:119-130` | `not_found`, `method_not_allowed` | Unknown codes fall back to `http_<status>`. |
| Metrics listener (`metrics.go:370-378`) | plain-text `unauthorized`, `method not allowed` | `fetchText()` throws `ApiError` with `http_<status>` and response text (`client.ts:105-118`). |

The README error-code table does not list `method_not_allowed` or `auth_unavailable`; the frontend fallback covers both without inventing semantics.

## Metrics mapping

| UI use | Metric name | Backend kind / source | Frontend aggregation |
|---|---|---|---|
| Submitted / completed / failed / dead / replayed / cancelled throughput | `jobs_submitted_total`, `jobs_completed_total`, `jobs_failed_total`, `jobs_dead_lettered_total`, `jobs_replayed_total`, `jobs_cancelled_total` | Counters in `internal/observability/metrics.go:27-33,82-88`; emitted by job service/worker dispatcher (`internal/jobs/service.go:69,86,144`; `internal/worker/dispatcher.go:149,220,243-246`). **Caveat:** `jobs_cancelled_total` is overcounted by backend BE-003; frontend summation faithfully reflects two duplicated/inflated sources. | Per-source snapshots, then non-negative deltas; missing/failed sources invalidate the interval (`web/src/hooks/useThroughput.ts:42-107`; `web/src/lib/prometheus.ts:197-200`). |
| Queue depth / oldest due | `jobs_queue_depth`, `jobs_oldest_due_seconds` | Whole-queue gauges refreshed by workers (`internal/worker/stats.go:41-42`; `metrics.go:95-96`). | `maxSamples()` across worker source; never summed (`web/src/hooks/useOperationalSnapshot.ts:31-33`). |
| Active handlers | `worker_active_count` | Gauge for handlers executing in a process (`metrics.go:92`). | `sumAcross()` across API and worker sources. |
| Heartbeat failures / expired leases | `worker_heartbeat_failures_total`, `worker_expired_leases_total` | Counters (`metrics.go:93-94`; `worker/dispatcher.go:185`; `worker/recovery.go:42-48`). | `sumAcross()` across sources. |
| DB pool in use / idle / waiters | `db_pool_in_use`, `db_pool_idle`, `db_pool_wait_count` | Per-process gauges (`metrics.go:97-99`; `cmd/api/main.go:109-117`; `cmd/worker/main.go:97-103`). | `sumAcross()` across sources. |
| DB pool configured maximum | `db_pool_max_conns` | Per-process gauge, help says "Configured maximum database connections." (`metrics.go:100`; `PollPoolStats` at `:441-458`). | Currently `sumAcross()` — **incorrect**, see FE-004. |
| Raw catalog / metadata / histogram grouping | all exported names plus `# HELP` / `# TYPE` | Prometheus text exposition (`metrics.go:361-385`). | `parsePrometheusText()` and `buildMetricCatalog()` in `web/src/lib/prometheus.ts`. |

## Contracts that do **not** exist

The UI does not call or claim the following; they were not found in the router or handlers:

- JSON metrics API, CORS support, identity endpoint exposing role/tenant, API-key management HTTP API.
- Free-text job search, global totals in list responses, queue/worker registries, pause/resume, drain, arbitrary retry.
- Server-side audit history including `replayed_by`, per-attempt execution history, payload inspection/redaction endpoint.
- Job update/delete endpoints.

These gaps are documented in `web/README.md:185-199` and are not faked in the UI.

## Verification limits

`UNVERIFIED`:

- authorized list/detail/cancel/replay responses;
- live metric values and rate-limit `Retry-After` handling against a real 429;
- cross-tenant HTTP rate-limit isolation (`internal/transport/http/router_test.go:516-556` uses one tenant; repository-level independence is tested at `tests/integration/rate_limit_test.go:61-67`);
- direct HTTP `scheduled_at` request/response mapping (`internal/transport/http/dto/job.go:15`; `handlers/jobs.go:91`; `dto/job.go:28`); relevant only if FE-005 is activated;
- `context.Canceled` → `408 request_canceled` (`handlers/jobs.go:309-310`);
- DB-backed integration outcomes, which skip without `TEST_DATABASE_URL` or `DATABASE_URL` (`tests/integration/jobs_api_test.go:29-39`);
- CLI runtime behavior (no `cmd/**/*_test.go` files);
- production proxy behavior.

Local proxy smoke checks observed real `200` health and real `401` API/metrics responses without tokens; no token value was printed or stored.
