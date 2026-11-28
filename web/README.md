# Durable Job Processor Dashboard

React/TypeScript operational dashboard for the existing Go backend. The UI never reimplements backend behavior and never accesses PostgreSQL.

## Implemented backend contract used here

Authoritative sources: `internal/transport/http/router.go`, `internal/transport/http/handlers/jobs.go`, `internal/transport/http/dto/job.go`, `internal/transport/http/middleware/auth.go`, `internal/domain/status.go`, `internal/observability/metrics.go`.

```text
GET  /health/live
GET  /health/ready
GET  /v1/jobs?status&job_type&created_after&created_before&limit&cursor
GET  /v1/jobs/{id}
POST /v1/jobs/{id}/cancel
POST /v1/jobs/{id}/replay
GET  /metrics  (separate API and worker listeners, Prometheus text format)
```

Job statuses are exactly: `queued`, `running`, `retry_wait`, `succeeded`, `dead`, `cancelled`.

`JobResponse` intentionally omits payload, idempotency key, lease internals and other actor identity. It does include `replayed_by` as the API key name when a job has been replayed; the UI displays that returned value without inferring an actor for other actions.

## Authentication and proxy

The backend has no CORS support and API keys are opaque. Access is through same-origin proxies so credentials stay server-side:

- `/api/*` → API router
- `/api-metrics/api/*` → API metrics listener
- `/api-metrics/worker/*` → worker metrics listener

Copy `.env.example` to `.env.local` and fill the server-only variables:

```dotenv
DJP_API_TOKEN=djp_...
DJP_METRICS_TOKEN=<metrics token>
```

Variables prefixed `DJP_` are read only by Vite's Node config and are never exposed to client code. Only `VITE_*` variables reach `import.meta.env`, and Vite rejects absolute base URLs so requests cannot bypass the injecting proxy. The target production proxy is documented in [`docs/PRODUCTION_ARCHITECTURE.md`](../docs/PRODUCTION_ARCHITECTURE.md); Vite dev/preview is not a production deployment path.

## Commands

```bash
npm install
npm run typecheck
npm run lint
npm test
npm run build
npm run dev
```

## Phase status

### Phase 1 — shell and overview

Implemented:

- Vite/React/TypeScript/Tailwind/shadcn-style UI foundation.
- Same-origin API and metrics proxies with server-side bearer injection.
- Central typed API client and error envelope handling.
- Dark charcoal sidebar, light responsive workspace, accessible navigation.
- Overview status snapshot from real status-filtered job-list pagination.
- Queue depth, oldest due age and worker health from real Prometheus text metrics.
- Throughput from deltas of real cumulative counters; no synthesized history.
- Recent activity from `GET /v1/jobs`.
- Skeleton, empty, partial and error states.

Verified:

- `npm run typecheck` passed.
- `npm run lint` passed.
- `npm test` passed (13 tests).
- `npm run build` passed.
- Through the Vite proxy: `/api/health/live` returned `200`; `/api/v1/jobs` returned the real `401 authentication_required`; both metrics proxies reached their listeners and returned `401` because no token was configured locally.

### Phase 2 — jobs list and job details

Implemented:

- Jobs list from `GET /v1/jobs` using only backend filters: `status`, `job_type`, `created_after`, `created_before` and `limit`.
- RFC3339 validation for created-at filters and rejection of impossible date ranges before a request is sent.
- Cursor pagination through `next_cursor`; no total count, page count or invented rows.
- A clearly scoped client-side filter that applies only to the currently loaded cursor page.
- Job details from `GET /v1/jobs/{id}` showing every public `JobResponse` field.
- Attempt progress from the aggregate `attempts`/`max_attempts` fields, with no per-attempt history invented.
- Derived timestamp timeline, result viewer, last-error panel, and an explicit payload-unavailable state.
- API error-envelope rendering and retry actions on both pages.

Verified:

- `npm run typecheck` passed.
- `npm run lint` passed.
- `npm test` passed (17 tests).
- `npm run format:check` passed.
- `npm run build` passed; the only output is the bundle-size warning inherited from Phase 1.
- Through the Vite proxy, list, detail, cancel and replay paths all reached the real backend and returned the real `401 authentication_required` response because no `DJP_API_TOKEN` is configured locally.
- Live authenticated rows remain unverified locally until a valid `DJP_API_TOKEN` is supplied.

### Phase 3 — operations and dead-letter jobs

Implemented:

- Cancel and replay confirmation dialogs on the Jobs list, Job details and Dead-letter pages.
- Cancel rules from the backend: queued/retry_wait are cancelled immediately with `200`; running jobs receive a durable request with `202` and `Cancel-Requested: true`; terminal jobs surface `409 invalid_transition`.
- Replay is offered for dead jobs without trusting or inferring client roles. The server decides operator access; `403 forbidden` is shown explicitly.
- Successful replay is reported from the returned `200` body as `retry_wait` with the returned `replay_count`.
- Explicit messages for `job_not_found`, rate limiting with `Retry-After`, and generic API error envelopes.
- Dead-letter view from `GET /v1/jobs?status=dead` with cursor pagination and no invented totals.
- Query invalidation after mutations so job, overview, list and metrics views refetch real state.

Verified:

- `npm run typecheck` passed.
- `npm run lint` passed.
- `npm test` passed (21 tests), including the cooperative `202` header, server `403`, successful replay and dead-letter filter cases.
- `npm run format:check` passed.
- `npm run build` passed; the only output is the existing bundle-size warning.
- Through the Vite proxy, the dead-letter filter, cancel and replay paths reached the real backend and returned the real `401 authentication_required` response because no `DJP_API_TOKEN` is configured locally.
- Authenticated live mutation outcomes remain unverified locally until a valid operator/client token is supplied; no role or transition result is faked.

### Phase 4 — queues, workers, metrics, activity and settings

Implemented:

- Queues page with shared `jobs_queue_depth` / `jobs_oldest_due_seconds` gauges and job types observed only in the current cursor page of `GET /v1/jobs`.
- Worker page with active handlers, heartbeat failures, expired leases, database pool gauges and raw active-handler samples from reachable metrics targets.
- Metrics page with API/worker source tabs, parsed `# HELP` / `# TYPE` metadata, metric family catalog, local name/help filtering, histogram suffix grouping and raw exposition text.
- Prometheus parser extended to retain metadata and group `_bucket`, `_sum` and `_count` samples under the base histogram family from the real `TYPE` line.
- Audit logs page backed by a browser-session store that records only responses to cancel/replay mutations, including status code, returned job status, `Cancel-Requested` handling and error codes. It is explicitly not server audit history and infers no actor.
- Settings page with a browser-local polling preference, visible-tab refresh rules, real liveness/readiness and metrics-target connection state, and explicit backend gaps.
- Refresh hooks now consume the shared polling store; hidden tabs stop automatic polling and `off` disables it without faking fresh data.

Verified:

- `npm run typecheck` passed.
- `npm run lint` passed.
- `npm test` passed (34 tests), including metadata parsing, histogram grouping, polling preferences, session activity and the five Phase 4 pages.
- `npm run format:check` passed.
- `npm run build` passed; the only output is the existing bundle-size warning.
- Through the Vite proxy, `/api/health/live` returned real `200 {"status":"ok"}` while `/api/v1/jobs` returned the real `401 authentication_required` and both metrics proxies returned real `401 unauthorized` because no tokens are configured locally.
- Authenticated queue, worker and metric values remain unverified locally until valid `DJP_API_TOKEN` and `DJP_METRICS_TOKEN` values are supplied; no values are synthesized.

### Phase 5 — final polish

Implemented:

- Route-level code splitting with a shared accessible loading fallback.
- Application-shell polish: skip-to-content link, labeled `main`, labeled navigation and Escape-to-close for the mobile drawer.
- Final test coverage for shell accessibility plus all Phase 4 stores and pages.
- Final documentation of contract scope, proxy security, phase status and backend gaps.

Verified:

- `npm run typecheck` passed.
- `npm run lint` passed.
- `npm test` passed (35 tests across 16 files).
- `npm run format:check` passed.
- `npm run build` passed with no bundle-size warning; the initial bundle is now 395.50 kB (124.88 kB gzip) and the Recharts-heavy Overview route is a separate chunk.
- Proxy verification remained unchanged: real `200` health and real `401` API/metrics responses through the same-origin paths.

### Phase 6 — production polish fixes

Implemented:

- Non-finite or absent metric values render as an em dash instead of `NaN`.
- A missing job id route reports an invalid route immediately instead of showing an endless skeleton.
- A failed Overview refresh hides stale job counts, charts and recent activity while keeping unrelated metrics health visible.
- Every data page has a real manual Refresh control, and the `Off` polling description points to it.
- Throughput snapshots are tracked per metrics target: failed targets, target recovery and counter resets invalidate the interval instead of producing fabricated spikes.
- All data tables use column scopes and focusable, labeled scroll regions for keyboard access.
- Job list rows use lightweight buttons with a single dialog host per page; Overview status counts use one bounded page per status plus one recent page (seven list calls per refresh instead of up to 31).
- Queued error state no longer shows stale observed-type counts.

Verified:

- `npm run typecheck` passed.
- `npm run lint` passed.
- `npm test` passed (50 tests across 22 files), including the new formatting, refresh, throughput, request-volume and accessibility regressions.
- `npm run format:check` passed.
- `npm run build` passed.
- Same-origin API/metrics paths and server-side token injection were unchanged.

Phase 1 production hardening excluded dashboard env files from the Docker build context and documented the production credential boundary. Later approved phases added the Nginx dashboard target, CI gates, and backend correctness/test fixes. All changes remain uncommitted pending explicit approval; no production deployment or Prometheus configuration change was made.

## Documented backend gaps

These are not implemented by the backend and are not faked in the UI:

- free-text job search;
- global status totals / total count in list responses;
- queue registry and pause/resume endpoints;
- worker registry and drain endpoint;
- arbitrary retry endpoint (only operator replay of dead jobs exists);
- server-side audit-log endpoint with per-action history (`replayed_by` is available only on replayed `JobResponse` records);
- per-attempt execution history;
- payload inspection / redaction endpoint;
- identity endpoint exposing tenant and role;
- JSON metrics API and backend CORS support;
- API-key management HTTP API.
