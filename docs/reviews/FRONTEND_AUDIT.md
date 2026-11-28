# Frontend Engineering Audit

> **Superseded.** This is a historical pre-remediation audit and describes the working tree at the date below. Implemented fixes are recorded in [`REMEDIATION_PLAN.md`](REMEDIATION_PLAN.md); current behavior is defined by backend source and the updated dashboard files. Do not use this document as the present contract.

- Date: 2026-11-26
- Scope: `web/` React/TypeScript dashboard and its integration with the existing Go backend.
- Mode: **read-only audit**. No application, backend, Docker, Prometheus, or CI file was modified.
- Authority: backend source is the source of truth. Docs were treated as claims to verify, not as contracts.
- Approval gate: fixes, commits, and pushes require explicit approval. None were performed.

## Executive summary

The dashboard code reviewed in `web/` is unusually disciplined about not inventing backend behavior: it uses only the real routes, DTO fields, statuses, filters, cursor pagination, Prometheus text metrics, and error envelope verified in source. No hidden mock data, hardcoded fallback payloads, fabricated totals, fake audit history, or synthesized metric history were found.

The main risks are not in individual request construction but in lifecycle and deployment:

1. Token injection exists only in Vite `server`/`preview` proxies; the repository has no production path for serving the dashboard with equivalent same-origin auth handling.
2. `.dockerignore` does not exclude `web/` or `web/.env.local`, while the Dockerfile copies the whole context into the builder stage; local dashboard tokens can enter builder layers.
3. The dashboard is untracked (`?? web/`) and is absent from Compose, Dockerfile targets, and CI. Root docs still say there is no browser UI.
4. Automated frontend checks pass when run alone, but two tests timed out when the suite ran concurrently with other npm checks.
5. One metric aggregation sums a per-process configured maximum across API and worker sources, which overstates the configured pool maximum.
6. Live authenticated behavior and browser/visual behavior remain `UNVERIFIED`.

All available static/dynamic checks were run; no dependency vulnerabilities were reported.

## Findings

| ID | Severity | Location | Summary | Backend changes required |
|---|---|---|---|---|
| FE-001 | High | `web/vite.config.ts:7-15,18-26,28-49,58-65`; `compose.yaml:35-146`; `Dockerfile:36-60`; `.github/workflows/ci.yml:116-176` | No production deployment path injects bearer tokens for the dashboard; only Vite dev/preview proxies do. | No API change; deployment/reverse-proxy work required. Yes only if the Go API is chosen as the token-injecting host. |
| FE-002 | Medium | `.github/workflows/ci.yml:12,63,82,101,116`; `web/README.md:43-50` | CI has no frontend install/typecheck/lint/test/build/audit job. | No |
| FE-003 | Medium | `web/src/pages/OverviewPage.test.tsx:26`; `web/src/pages/JobsPage.test.tsx:39`; first `npm test` output | Tests are timing-sensitive under parallel load. | No |
| FE-004 | Medium | `web/src/hooks/useOperationalSnapshot.ts:31-40`; `internal/observability/metrics.go:97-100`; `cmd/api/main.go:109-117`; `cmd/worker/main.go:97-103` | `db_pool_max_conns` is summed across processes although it is a per-process configured maximum. | No |
| FE-005 | Low | `web/src/api/jobs.ts:61-77`; `web/src/api/types.ts:50-56`; `web/README.md:12` | `createJob`/`CreateJobRequest` is defined but not consumed by any page. | No |
| FE-006 | Medium | `README.md:62-63,79-81`; `web/README.md:183`; `git status --short` → `?? web/` | Root docs say no browser UI exists while an untracked dashboard does. | No |
| FE-007 | Low | `docs/ROADMAP.md:23-24`; `README.md:1272-1274` | Architecture authority is contradictory: DOCX vs Mermaid. | No |
| FE-008 | Low | `web/.env.example:1-3`; `web/src/api/client.ts:62-65,105-108` | Client-visible base URLs can be pointed off-origin, bypassing the only token-injection layer and backend CORS is absent. | No |
| FE-009 | High | `.dockerignore:1-10`; `Dockerfile:18-26` | Docker build context includes `web/` and `web/.env.local`; local dashboard tokens can leak into builder layers/cache. | No |

### FE-001 — No production dashboard delivery path

**What.** The only bearer injection is `bearerProxy()` in `web/vite.config.ts:7-15`, attached to `server.proxy` and `preview.proxy` at `web/vite.config.ts:58-65`. The proxy targets are read from server-only `DJP_*` variables at `web/vite.config.ts:18-26`. Compose ships `postgres`, `migrate`, `apikey`, `api`, `worker`, `prometheus`, and `grafana` services (`compose.yaml:35-142`) but no dashboard service. Dockerfile runtime targets are only `api`, `worker`, `migrate`, and `apikey` (`Dockerfile:36-60`). CI's container matrix builds those same four targets (`.github/workflows/ci.yml:116-176`).

**Why.** A production build of static assets has no deployed reverse proxy that can keep `DJP_API_TOKEN` and `DJP_METRICS_TOKEN` server-side. Pointing the browser directly at the backend would require either browser-held tokens or CORS; the backend router has no CORS middleware (`internal/transport/http/router.go:133-139`), and browser-held tokens would break the stated security model.

**Evidence.** `web/vite.config.ts:28-49` defines `/api-metrics/api`, `/api-metrics/worker`, and `/api` proxies. `web/src/api/client.ts:62-75,105-120` resolves all browser requests through `VITE_API_BASE_URL`/`VITE_METRICS_BASE_URL`, defaulting to those same-origin prefixes. `web/README.md:24-39` documents this as the access model.

**Recommendation.** First decide whether `web/` is a prototype or a supported deliverable. If supported, add a committed build/serve path with a same-origin reverse proxy that injects tokens server-side, plus Compose/Docker/CI coverage. If prototype-only, say so explicitly in root docs and keep it out of deployment matrices. Do not expose `DJP_*` values through `VITE_*` or browser storage.

### FE-002 — CI does not guard the frontend

**What.** CI jobs are `go`, `lint`, `vulnerability-scan`, `sbom`, and `containers` (`.github/workflows/ci.yml:12,63,82,101,116`). Searching the workflow for `web`, `npm`, `node`, and `vite` produced no frontend job. The dashboard documents its own commands at `web/README.md:43-50`.

**Why.** The dashboard can drift or break without CI feedback; this is especially relevant while `web/` is untracked.

**Evidence.** Local checks pass: `npm ci`, `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run build`, and `npm audit` all succeeded when run locally. None of those commands is represented in CI.

**Recommendation.** After FE-001/FE-006 decide the dashboard's status, add a `frontend` job running those commands with a pinned Node version and `npm ci`. Treat the first `npm test` timing result (FE-003) before making it a required check.

### FE-003 — Tests are timing-sensitive under load

**What.** The first `npm test` run, executed while other npm checks were active, reported `2 failed | 44 passed (46)`: `OverviewPage.test.tsx` could not find the "Status distribution" heading within its wait window, and `JobsPage.test.tsx:39` hit a 5000 ms `TestTimeoutError`. A clean rerun alone reported `21 passed (21)` files and `46 passed (46)` tests in 26.75 s.

**Why.** The suite passes in isolation but is not robust to CPU contention. CI or local parallel scripts could produce flaky failures that do not indicate product defects.

**Evidence.** Test logs: `/tmp/opencode/npm-test.log` and `/tmp/opencode/npm-test-rerun.log`. The affected tests rely on async rendering/waiting at `web/src/pages/OverviewPage.test.tsx:26` and `web/src/pages/JobsPage.test.tsx:39`.

**Recommendation.** Make waits deterministic (explicit `waitFor` conditions or fake timers), avoid fixed-duration assumptions, and consider a single global `testTimeout` appropriate for jsdom. Re-run with parallel npm commands to prove stability before adding the suite to CI.

### FE-004 — `db_pool_max_conns` is summed incorrectly

**What.** `web/src/hooks/useOperationalSnapshot.ts:37-40` sums `db_pool_in_use`, `db_pool_idle`, `db_pool_wait_count`, and `db_pool_max_conns` across parsed API and worker metrics. The first three are per-process instantaneous/cumulative pool values where summation can be meaningful; `db_pool_max_conns` is defined as "Configured maximum database connections." (`internal/observability/metrics.go:97-100`).

**Why.** Both API and worker processes create their own pools (`cmd/api/main.go:46-55,109-117`; `cmd/worker/main.go:46-56,97-103`) and publish their own `MaxConns` gauge. With the default/no override configuration, the UI can show `20` for a configured maximum of `10`. The adjacent code already uses `maxSamples()` for queue gauges precisely because those are duplicated whole-queue values (`web/src/hooks/useOperationalSnapshot.ts:31-33`).

**Evidence.** `internal/observability/metrics.go:441-458` publishes each process's `PoolStats.MaxConns` directly. `web/src/hooks/useOperationalSnapshot.ts:40` uses `sumAcross(all, 'db_pool_max_conns')`.

**Recommendation.** Use `maxSamples()` across sources for `dbPoolMaxConns`, or change the label/hint to "sum of per-process maxima" only if that is the intended operational meaning. Prefer preserving the backend's documented meaning: configured maximum per process.

### FE-005 — Unused job-submission API surface

**What.** `createJob()` (`web/src/api/jobs.ts:61-77`) and `CreateJobRequest` (`web/src/api/types.ts:50-56`) exist, and `POST /v1/jobs` is documented in `web/README.md:12`, but no page or hook consumes `createJob`. `GET /v1/jobs`, cancel, replay, health, and metrics are the only calls used by the UI.

**Why.** Dead API code increases review surface and can be mistaken for a working "new job" feature. It also carries request-shape fields not validated anywhere in the UI.

**Evidence.** Repository-wide search found `createJob` only in `web/src/api/jobs.ts`; `CreateJobRequest` only in `web/src/api/jobs.ts` and `web/src/api/types.ts`.

**Recommendation.** Remove both unless a job-submission page is explicitly approved. If kept, add a test that exercises the exact backend DTO and error semantics, and document that it is library-only.

### FE-006 — Root documentation contradicts the working tree

**What.** `README.md:62-63` says "There is no browser-based job management UI," and `README.md:79-81` lists a job-management web UI as not included. The working tree contains `web/` with a full dashboard and `web/README.md:1-3`, while `git status --short` reports `?? web/`. `web/README.md:183` says the dashboard files remain uncommitted pending approval.

**Why.** A reader cannot tell whether the UI is supported, abandoned, or awaiting approval. This compounds FE-001 because the docs currently describe the deployed stack, not the working tree.

**Evidence.** `README.md:62-63,79-81`; `web/README.md:183`; `git status --short`.

**Recommendation.** Align the root README with the approved outcome: either state that the committed/deployed stack has no UI and `web/` is an uncommitted prototype, or commit and document the dashboard as a supported component with deployment instructions.

### FE-007 — Architecture authority conflict

**What.** `docs/ROADMAP.md:23-24` calls the DOCX the authoritative architecture design. `README.md:1272-1274` calls the Mermaid source authoritative and says the DOCX/SVG/PNG are older presentation copies that may lag code.

**Why.** The UI audit deliberately used backend source and Mermaid as authority. Leaving two "authoritative" sources invites future drift.

**Evidence.** The SVG is Matplotlib-generated with vector-outline labels and no machine-readable `<text>`/`<tspan>` elements; PNG/DOCX content was checked by metadata only and remains `UNVERIFIED`.

**Recommendation.** Pick one authority in both files. Prefer backend source for API contracts and Mermaid for diagrams; demote the DOCX to a presentation artifact.

### FE-008 — Off-origin base URLs bypass the token-injection boundary

**What.** `VITE_API_BASE_URL` and `VITE_METRICS_BASE_URL` are client-visible and default to `/api` and `/api-metrics` (`web/.env.example:1-3`; `web/src/api/client.ts:62-65,105-108`). `bearerProxy()` is attached only to the Vite proxy keys in `web/vite.config.ts:28-49`.

**Why.** If either base URL is changed to an external origin, browser requests go directly to that origin without the server-injected `Authorization` header. The backend has no CORS support, so the result is a real authentication/CORS failure rather than a safe fallback.

**Evidence.** `web/vite.config.ts:7-15,43-48`; `internal/transport/http/router.go:133-139`; grep confirmed only `VITE_API_BASE_URL` and `VITE_METRICS_BASE_URL` are client-exposed variables.

**Recommendation.** Keep these values same-origin by default; document that they must point to a proxy that injects tokens. Optionally validate at config/build time and reject absolute external URLs unless an explicit alternate auth design is approved.

### FE-009 — Docker build context can include local dashboard tokens

**What.** `.dockerignore:1-10` excludes `.git`, `.github`, root `.env`, build outputs, and coverage files, but does not exclude `web/`, `web/node_modules`, or `web/.env.local`. `Dockerfile:18-26` copies the whole context with `COPY go.mod go.sum ./` then `COPY . .` into the builder stage.

**Why.** `web/README.md:32-37` instructs developers to put `DJP_API_TOKEN` and `DJP_METRICS_TOKEN` into a local env file. Although no final image serves the dashboard, those files can enter builder-stage layers and build cache. This is a real secret-leak path even though the web assets are not in the runtime images.

**Evidence.** `.dockerignore:1-10`; `Dockerfile:13-26`; `web/README.md:32-39`; `web/.env.example:5-10`.

**Recommendation.** Add `web/node_modules`, `web/dist`, and `web/.env*` (at minimum `web/.env.local`) to `.dockerignore`. If the dashboard is later committed as a supported build stage, use a dedicated multi-stage Node build that copies only source and build artifacts, never local env files.

**Backend changes required.** No. Docker build-context change required.

## What was verified as correct

- **Routes and methods.** Frontend calls match the authoritative router: `GET /health/live`, `GET /health/ready`, `GET/POST /v1/jobs`, `GET /v1/jobs/{id}`, `POST /v1/jobs/{id}/cancel`, `POST /v1/jobs/{id}/replay` (`internal/transport/http/router.go:77-99`; `web/src/api/health.ts:4-9`; `web/src/api/jobs.ts:49-93`). No invented endpoint is called.
- **Statuses.** The frontend enum is exactly `queued`, `running`, `retry_wait`, `succeeded`, `dead`, `cancelled` (`web/src/api/types.ts:1-10`; `internal/domain/status.go:6-33`).
- **DTO fidelity.** `Job` mirrors every public `JobResponse` field (`web/src/api/types.ts:12-30`; `internal/transport/http/dto/job.go:20-40`). Payload, idempotency key, lease internals, actor identity, and `replayed_by` are absent from both source and UI.
- **Filters and pagination.** `status`, `job_type`, `created_after`, `created_before`, `limit`, and `cursor` are the only list parameters (`web/src/api/jobs.ts:20-53`; `internal/transport/http/handlers/jobs.go:143-183`). Frontend limit bounds 1–100 match `jobs.MaxListLimit = 100` (`web/src/api/jobs.ts:11-12,21-26`; `internal/jobs/list.go:16-20,51-54`). `next_cursor` is opaque and no total is invented (`internal/transport/http/dto/job.go:73-77`; `web/src/api/types.ts:41-44`).
- **Mutation semantics.** Cancel reads `Cancel-Requested: true` for cooperative 202 responses (`web/src/api/operations.ts:10-17`; `internal/transport/http/handlers/jobs.go:193-230`). Replay does not infer roles in the browser; the server rejects non-operators with 403 (`internal/transport/http/router.go:97-99`; `internal/transport/http/handlers/jobs.go:245-255`).
- **Error handling.** `ApiError` preserves status, code, headers, and `Retry-After` (`web/src/api/client.ts:16-29`); malformed/non-envelope bodies fall back to `http_<status>` (`web/src/api/client.ts:78-87`), which covers undocumented backend codes such as `method_not_allowed` and `auth_unavailable`.
- **Metrics transport.** The UI requests Prometheus text, not JSON: `/api/metrics` and `/worker/metrics` are prefixed with `/api-metrics` by `fetchText` (`web/src/api/metrics.ts:23-28`; `web/src/api/client.ts:105-120`), then proxied to the separate listeners (`web/vite.config.ts:28-49`; `internal/observability/metrics.go:361-385`).
- **No fabricated history.** Overview counts are one bounded page per status plus one recent page, labeled as lower bounds (`web/src/hooks/useOverview.ts:19-38`); throughput comes only from non-negative counter deltas and invalidates on missing/negative deltas (`web/src/hooks/useThroughput.ts:31-107`; `web/src/lib/prometheus.ts:197-200`). The UI does not synthesize spikes; however `jobs_cancelled_total` is inflated by backend BE-003 before it reaches the UI.
- **Session activity is explicitly local.** The audit page uses `sessionStorage` under `djp.session.activity.v1`, records only cancel/replay HTTP responses, and is labeled as not server audit history (`web/src/hooks/sessionActivity.ts:22-23,50-59,79-87,100-106`; `web/src/pages/AuditLogsPage.tsx:1-181`).
- **Rendering safety.** No `dangerouslySetInnerHTML`, `innerHTML`, `eval`, or `javascript:` usage was found. `JsonViewer` renders stringified data as a React text child in `<pre><code>` (`web/src/components/common/json-viewer.tsx:3-13`).

## Checks run

| Check | Result | Notes |
|---|---|---|
| `npm ci` | Pass | 439 packages added, 440 audited, `found 0 vulnerabilities`; warning: `eslint@9.39.5` deprecated. |
| `npm run typecheck` | Pass | `tsc --noEmit`. |
| `npm run lint` | Pass | `eslint . --max-warnings 0`. |
| `npm run format:check` | Pass | Prettier clean. |
| `npm test` (parallel with other npm checks) | 2 failed / 44 passed | See FE-003. |
| `npm test` (alone) | Pass | 21 files, 46 tests, 26.75 s. |
| `npm run build` | Pass | Vite v8.4.0; type-check plus production bundle succeeded. |
| `npm audit` | Pass | `found 0 vulnerabilities`. |
| `go test ./...` | Pass | Backend packages pass; integration coverage depends on env (see below). |
| `go vet ./...` | Pass | No output. |

## `UNVERIFIED` items

- Authenticated live list/detail/cancel/replay behavior: `DJP_API_TOKEN` was not available. Real `401 authentication_required` was observed through the proxy; authorized rows and mutations were not exercised.
- Authenticated/live metric values: `DJP_METRICS_TOKEN` was not available. Both metrics proxies reached their listeners and returned real `401 unauthorized`; parsed values were not validated against a live exporter.
- `TEST_DATABASE_URL` / `DATABASE_URL` not set for live DB-backed integration verification; all DB-backed integration tests skip at `tests/integration/jobs_api_test.go:29-39`. Source-verified unit behavior does not replace those outcomes.
- Cross-tenant HTTP rate-limit isolation is `UNVERIFIED`: `internal/transport/http/router_test.go:516-556` exercises only one tenant, although repository-level tenant/scope independence is tested at `tests/integration/rate_limit_test.go:61-67`.
- Direct HTTP `scheduled_at` request/response mapping is `UNVERIFIED`: the field exists at `internal/transport/http/dto/job.go:15`, maps to `RunAt` at `handlers/jobs.go:91`, and returns as `run_at` at `dto/job.go:28`, but create HTTP tests omit it. This matters only if the unused `createJob()` helper is activated (FE-005).
- `context.Canceled` → `408 request_canceled` (`handlers/jobs.go:309-310`) has no direct HTTP test and is `UNVERIFIED`.
- CLI runtime behavior is `UNVERIFIED`; no `cmd/**/*_test.go` files exist.
- Desktop/tablet/mobile responsive rendering, keyboard-only flows, and live polling race conditions require browser/manual verification.
- PNG/DOCX visual content is `UNVERIFIED`; metadata and Mermaid were reviewed only.
- A production deployment of the dashboard does not exist, so production token injection and proxy behavior are `UNVERIFIED` by construction.

## Out-of-scope backend and documentation observations

Backend defects and doc drift were noticed while establishing source authority. They were **not fixed** and are not part of the frontend change set. Full evidence is in `docs/reviews/REMEDIATION_PLAN.md`; separate approval is required.

- **BE-001** — full-jitter zero delay is overloaded as "dead-letter immediately" (`internal/retry/backoff.go:72-90`; `internal/worker/worker.go:148,152-156`; `internal/worker/dispatcher.go:121-125,245-249`; `internal/postgres/queue_repository.go:140-171`).
- **BE-002** — panic after headers are written reports the wrong status and can append malformed JSON (`internal/transport/http/middleware/common.go:59-75,82-93`; `internal/transport/http/middleware/metrics.go:20-27,47-55`).
- **BE-003** — `jobs_cancelled_total` is overcounted by API cancellation, idempotent repeats, and worker finalization (`internal/jobs/list.go:126-130`; `internal/postgres/job_repository.go:315-325`; `internal/worker/dispatcher.go:208-222`).
- **DOC-001** — README says `Content-Type: application/json` is required (`README.md:633-637`), but the handler decodes JSON without checking the header (`internal/transport/http/handlers/jobs.go:69-78,284-295`).
- **DOC-002** — webhook private-IP rules are documented only for `production`/`prod`/`live`, but source rejects a broader set of production-like tokens and requires an explicit development token (`internal/config/config.go:296-334`).

## Approval status

No fix was applied to `web/` or backend/infrastructure files. `web/` remains untracked. No commit or push was made.
