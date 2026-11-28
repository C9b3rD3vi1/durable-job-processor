# Remediation Plan

- Date: 2026-11-26
- Last updated: 2026-11-28
- Status: **Phases 1–4 implemented and verified; post-review blockers and the explicitly approved backend hardening follow-up fixed and re-verified.** No further phase was requested; no commit or push was performed.
- Approval rule: implement only after explicit approval. Backend, Docker, Prometheus, and CI changes require separate explicit approval because the original task was audit-only.
- Source documents: `docs/reviews/FRONTEND_AUDIT.md`, `docs/reviews/API_INTEGRATION_MATRIX.md`, `docs/reviews/SECURITY_REVIEW.md`.

## Priority summary

| Priority | IDs | Theme | Approval needed |
|---|---|---|---|
| P0 | FE-001, FE-008, FE-009 | Decide the dashboard's product status and secure deployment/build boundary | Product decision + infra/Docker/CI approval |
| P1 | FE-002, FE-003, FE-004, FE-006 | Protect the code with CI, stabilize tests, fix one metric aggregation, align docs | Frontend/doc approval |
| P2 | FE-005, FE-007, DOC-001, DOC-002 | Remove dead code, align architecture authority, fix doc drift | Frontend/doc approval |
| P3 | BE-001, BE-002, BE-003, TEST-001 | Backend correctness defects and test-coverage gaps found during audit, out of original scope | Separate backend approval |

## P0 — Product and deployment decision

### FE-001 — Production dashboard delivery path

**Action.** Choose one of two directions:

1. **Prototype-only.** Keep `web/` uncommitted or commit it as clearly labeled non-deployed tooling; update root docs accordingly. No proxy work is required.
2. **Supported dashboard.** Commit the dashboard and add a production path that serves built assets behind a same-origin reverse proxy which injects `DJP_API_TOKEN` and `DJP_METRICS_TOKEN` server-side.

**Files involved.** `web/vite.config.ts`, `README.md`, `web/README.md`, and new deployment/proxy files if direction 2 is chosen. Existing `compose.yaml`, `Dockerfile`, and `.github/workflows/ci.yml` would need updates only under direction 2.

**Acceptance criteria.**

- No `DJP_*` token value appears in client bundles or browser storage; only `VITE_*` base URLs remain client-visible.
- A deployed dashboard reaches `/api/*` and `/api-metrics/*` through same-origin paths with server-side bearer injection.
- Health endpoints and metrics sources report real statuses; unauthenticated metrics still return real `401` when a token is configured.
- Root docs accurately state whether the UI is supported/deployed.

**Verification.**

- Build the bundle and grep `dist/` for token names/values.
- Through the deployed origin, confirm real `200` health and real `401` API/metrics responses without tokens.
- With approved test credentials, confirm authorized list/detail and metric values. Do not print secrets.

**Backend changes required.** No API change. Required infrastructure change; "yes" only if the Go API itself is modified to host/inject credentials instead of a reverse proxy.

### FE-008 — Off-origin base URLs

**Action.** Document and preferably enforce that `VITE_API_BASE_URL` and `VITE_METRICS_BASE_URL` stay same-origin or point to an equivalent token-injecting proxy.

**Files involved.** `web/.env.example`, `web/README.md`, optionally `web/vite.config.ts` for build-time validation.

**Acceptance criteria.**

- Documentation explicitly says absolute external values bypass bearer injection and will fail because backend CORS is absent.
- If validation is added, an external absolute base URL fails the build with a clear message unless explicitly exempted.

**Verification.** Set an external base URL in a scratch env and confirm the documented/validated behavior without using real tokens.

**Backend changes required.** No.

### FE-009 — Exclude dashboard env files from Docker context

**Action.** Add `web/node_modules`, `web/dist`, and `web/.env*` to `.dockerignore`. If a web build stage is later added, copy only the manifest/source files required for that build.

**Files involved.** `.dockerignore`; optionally future Dockerfile web stage.

**Acceptance criteria.**

- A scratch `web/.env.local` containing a dummy token is not present in the Docker build context or any builder layer.
- Existing Go image targets still build and run.

**Verification.** Use `docker build --progress=plain` with a dummy sentinel file and confirm it is not sent/copied; inspect the builder stage layers if available. Do not use real tokens.

**Backend changes required.** No. Docker build-context change required.

## P1 — Correctness and guardrails

### FE-002 — Frontend CI job

**Action.** Add a `frontend` job to `.github/workflows/ci.yml` running, in order: `npm ci`, `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test`, `npm run build`, `npm audit`. Pin Node with `actions/setup-node` using a version declared in `web/package.json` or a new `.nvmrc`.

**Acceptance criteria.**

- The job runs on push and PR, independently of Go jobs.
- It uses `npm ci`, not `npm install`.
- It fails on any check failure or any dependency vulnerability.

**Verification.** Confirm CI output contains all seven commands and that the frontend job appears in a PR check run.

**Backend changes required.** No. CI approval required.

### FE-003 — Test timing stability

**Action.** Replace timing-dependent waits in `OverviewPage.test.tsx` and `JobsPage.test.tsx` with deterministic state assertions; consider a single global `testTimeout` for jsdom. Then make the CI job from FE-002 required.

**Acceptance criteria.**

- `npm test` passes three consecutive runs, including one run concurrent with typecheck/lint/build commands.
- No test relies on a fixed 5 s window to infer that a heading or row should have rendered.

**Verification.** Use the same commands that produced the first failure: parallel npm checks plus a clean `npm test` rerun.

**Backend changes required.** No.

### FE-004 — `db_pool_max_conns` aggregation

**Action.** Change `web/src/hooks/useOperationalSnapshot.ts:40` to use `maxSamples()` across parsed sources, matching the queue-gauge treatment at lines 31-33. Update any hint text that implies an aggregate capacity.

**Acceptance criteria.**

- With `10` configured in both API and worker metrics, the UI shows `10`, not `20`.
- If one target is unavailable, the UI shows the observed value from the reachable target or `—` when neither is reachable.
- Existing unit tests for operational snapshots are updated to assert this behavior.

**Verification.** Add a test with duplicated `db_pool_max_conns{...} 10` samples in both sources and assert `dbPoolMaxConns === 10`.

**Backend changes required.** No, unless the team decides the backend should emit a cluster-wide maximum instead of a per-process value.

### FE-006 — Root documentation status

**Action.** After the P0 decision, update `README.md:62-63,79-81` and `web/README.md:183` so they agree about whether the UI exists, is committed, and is deployed.

**Acceptance criteria.**

- No statement says "no browser UI" while a supported dashboard is present.
- If prototype-only, the README says so explicitly and points to `web/README.md` for local-only usage.

**Verification.** Read the docs as a new contributor and confirm the deployment status is unambiguous.

**Backend changes required.** No.

## P2 — Cleanup

### FE-005 — Unused `createJob`

**Action.** Remove `createJob()` and `CreateJobRequest`, plus the `POST /v1/jobs` line in `web/README.md` if it was only documenting the dead helper. If a submission page is desired instead, treat it as a new feature with its own contract review.

**Acceptance criteria.**

- Typecheck, lint, and tests pass after removal.
- No dead request builder remains that could be mistaken for a working feature.

**Verification.** Grep for `createJob` and `CreateJobRequest`; expect no matches outside historical docs.

**Backend changes required.** No.

### FE-007 — Architecture authority

**Action.** Choose one authoritative architecture source in `README.md:1272-1274` and `docs/ROADMAP.md:23-24`. Recommend Mermaid plus backend source; demote DOCX/SVG/PNG to presentation copies.

**Acceptance criteria.** Both documents name the same authority and the same status for AWS/Terraform/Kubernetes branches.

**Verification.** Grep both docs for "authoritative" and confirm a single answer.

**Backend changes required.** No.

### DOC-001 — `Content-Type` requirement is documented but not enforced

**Evidence.** `README.md:633-637` marks `Content-Type: application/json` as required. `internal/transport/http/handlers/jobs.go:69-78,284-295` decodes JSON without checking the header. The web client does send the header (`web/src/api/client.ts:67-70`), so this is documentation drift rather than a frontend defect.

**Action.** Either remove "required" from the docs or enforce the header in the backend. Do not change the frontend based on this item.

**Backend changes required.** No for doc correction; yes only if enforcement is chosen. Doc-only approval required.

### DOC-002 — Webhook private-IP rule is understated

**Evidence.** `.env.example:28-34` and `README.md:1017,1030-1031` describe rejection only for `production`, `prod`, or `live`. `internal/config/config.go:296-334` rejects a broader set of production-like tokens and requires an explicit development/local/test token.

**Action.** Update docs to state the actual fail-closed rule. No code change is implied; implementation is stricter than docs.

**Backend changes required.** No, doc-only. Approval required.

## P3 — Backend observations found during audit (separate approval)

These defects were observed while using backend source as the contract authority. They are **not** frontend defects and were not changed.

### BE-001 — Zero jitter can dead-letter retryable failures

**Evidence.**

- Full jitter deliberately includes zero: `internal/retry/backoff.go:72-90`; `DelayWithJitter()` returns `0` when jitter is `<= 0` (`:84-85`).
- The worker derives retry delay with `rand.Float64` at `internal/worker/worker.go:148,152-155`.
- Dispatcher only computes a positive delay when `ShouldRetry()` is true (`internal/worker/dispatcher.go:121-125`), but `fail()` treats `retryDelay <= 0` as immediate dead-letter (`internal/worker/dispatcher.go:225-249`).
- PostgreSQL `FailJob` likewise selects `'dead'` when the delay argument is null/non-positive (`internal/postgres/queue_repository.go:135-159`).

**Why.** "Retryable failure with a zero-length computed delay" is conflated with "do not retry". A retryable transient failure can be dead-lettered if the jitter draw is exactly zero or if a deterministic/test jitter of zero is supplied.

**Recommended fix.** Carry retryability separately from delay duration. For example, pass an explicit `shouldRetry` flag to `FailJob` and keep `run_at = now()` for zero delay; or clamp full-jitter delays to a small positive minimum and reserve `0` strictly for no-retry. Add a regression test that forces jitter to zero and asserts `retry_wait`, `jobs_retried_total`, and no `jobs_dead_lettered_total`.

**Backend changes required.** Yes. Do not bundle with frontend fixes without explicit approval.

### BE-002 — Panic after headers written reports the wrong status

**Evidence.**

- `Recoverer()` writes a fresh `500` response on any recovered panic (`internal/transport/http/middleware/common.go:52-80`), even if the handler already called `WriteHeader`/`Write`.
- `statusRecorder.WriteHeader()` records only the first status (`common.go:82-93`), so request logging uses the original status (for example `200`).
- Metrics and logger wrap outside/inside this chain per `internal/transport/http/router.go:133-139`, so the observed status can be undercounted as `5xx`.

**Why.** Go cannot change HTTP status after headers are sent; the client sees the original status while the recoverer emits a superfluous `WriteHeader(500)` body/attempt. Telemetry then records a success instead of a failure.

**Recommended fix.** Make the recorder suppress a second `WriteHeader` once a status has been committed, and either buffer handler responses until completion or emit an error body only when no status has been written. Add a test where a handler writes `200` then panics; assert client status, logged status, and `api_http_requests_total{status="500"}` agree.

**Backend changes required.** Yes. Do not bundle with frontend fixes without explicit approval.

### BE-003 — `jobs_cancelled_total` is overcounted

**Evidence.**

- API `Cancel()` increments `jobs_cancelled_total` for every successful service call, including cooperative cancels and idempotent repeats on already-cancelled jobs (`internal/jobs/list.go:126-130`; `internal/postgres/job_repository.go:315-325` returns already-cancelled as success).
- Worker finalization increments the same metric again in `internal/worker/dispatcher.go:208-222`.
- API and worker use separate registries (`cmd/api/main.go:41`; `cmd/worker/main.go:39`), so a dashboard that sums both sources double-counts cooperative cancellations. The frontend currently does sum both (`web/src/hooks/useOperationalSnapshot.ts:34-36`).

**Why.** The cancellation counter is intended to count cancellations, but it currently counts API requests plus worker completions plus repeats. Cancellation rate panels and frontend throughput deltas are inflated.

**Recommended fix.** Define the metric semantics first. Count only durable state transitions to `cancelled` in one place (preferably the repository/worker finalization), or add distinct labels/sources for request vs completion and update dashboards accordingly. Add tests that force immediate cancel, cooperative cancel, and repeated cancel, asserting exactly one increment per durable transition.

**Backend changes required.** Yes. Do not bundle with frontend fixes without explicit approval.

### TEST-001 — Close backend test-coverage gaps

**Evidence.**

- Cross-tenant HTTP rate-limit isolation is `UNVERIFIED`: `internal/transport/http/router_test.go:516-556` uses one tenant; repository-level proof is at `tests/integration/rate_limit_test.go:61-67`.
- Direct HTTP `scheduled_at` mapping is `UNVERIFIED`: request field `internal/transport/http/dto/job.go:15`, mapping `handlers/jobs.go:91`, response field `dto/job.go:28`; create tests omit it.
- `context.Canceled` → `408 request_canceled` is `UNVERIFIED` at HTTP level (`handlers/jobs.go:309-310`).
- All DB-backed integration tests skip without `TEST_DATABASE_URL` or `DATABASE_URL` (`tests/integration/jobs_api_test.go:29-39`).
- No `cmd/**/*_test.go` files exist; CLI runtime behavior is `UNVERIFIED`.

**Action.** Add targeted tests with the same env gating already used by integration tests. Do not use live secrets in unit tests.

**Backend changes required.** Yes, test-only changes. Separate approval required.

## Verification matrix after implementation

| Area | Command / action | Expected |
|---|---|---|
| Frontend static gates | `npm ci && npm run typecheck && npm run lint && npm run format:check && npm run build && npm audit` | All pass; 0 vulnerabilities. |
| Frontend tests | `npm test` alone and under parallel load | Phase 4: 49 tests pass in three consecutive runs, including one concurrent with typecheck/lint/build (FE-003). Post-review throughput regression: 50 tests. Backend hardening follow-up: 63 tests across 26 files. |
| API fidelity | Re-run source-to-source comparison against `internal/transport/http/router.go` and `handlers/jobs.go` | No new endpoint, status, or role claim introduced. The public job response now includes the backend's existing `replayed_by` field. |
| Token safety | Grep built bundle for `DJP_` and for real token values | No matches; re-run after the latest frontend build in the backend hardening follow-up. |
| Docker context safety | Build with dummy `web/.env.local` sentinel | Sentinel absent from context/layers; Go targets still build. |
| Live unauthenticated smoke | Health `200`, API `401 authentication_required`, metrics `401 unauthorized` | Real backend responses, no synthetic fallbacks. |
| Live authenticated smoke (requires approval/credentials) | List/detail/cancel/replay and metric values | Real values only; secrets never printed. Still `UNVERIFIED` with production credentials. |
| Backend contract gaps | Add router-level cross-tenant rate-limit test, direct HTTP `scheduled_at` test, and `context.Canceled` → `408` test | Previously `UNVERIFIED` behaviors become source- and test-verified; `go test ./...` and `go vet ./...` pass. |
| Backend BE fixes | Targeted Go tests for zero jitter, panic-after-write, and cancellation accounting | New regressions pass; `go test ./...` and `go vet ./...` pass. |
| Backend hardening follow-up | Atomic cancel/recovery, revoked-key rejection, webhook TLS dialer clearing, unknown metric rejection, tightened built-in payload validation, and `replayed_by` exposure | Targeted unit tests, DB-gated integration tests, and the full `-race` suite pass; no further dead-code cleanup performed. |
| Local deployment simulation | `deploy/local-simulation/compose.yaml` with dummy tokens | Real `200`/`401`/metrics responses; existing stack untouched. |

## Implementation and verification log

### Phase 1 — approved and implemented

- Docker context hardening (`.dockerignore`), Vite same-origin base URL guard, and root/web/roadmap documentation alignment.
- Go and frontend gates passed; token sentinel and built-bundle checks found no leaked credentials.

### Phase 2 — approved and implemented

- Self-contained non-root Nginx `dashboard` target, Compose service/runtime env wiring, healthchecks, NPM-compatible TLS-forwarding guidance, CI container matrix, and architecture documentation.
- `DOCKER_BUILDKIT=0 docker compose build dashboard` passed.
- Isolated smoke test passed: SPA root/fallback `200`, health `200`, unauthenticated API `401 invalid_api_key`, API and worker metrics reachable, three server-side bearer injection rules present, and no `DJP_` string in the served bundle. No live credential value was used.

### Phase 3 — approved and implemented

- FE-004: `db_pool_max_conns` is the maximum configured cap across process targets instead of a sum; regression test added.
- BE-001: explicit retryability is passed to `FailJob`; zero-jitter retryable failures now become `retry_wait`; PostgreSQL transition uses `$3::boolean`; unit and DB-gated regression tests added.
- BE-002: `Recoverer` no longer rewrites an already committed response; committed status/body are preserved, and logs/metrics record the status actually sent; recorder chain exposes commitment state; regression tests added.
- BE-003: `jobs_cancelled_total` counts one API/worker-finalized transition to `cancelled`, not cooperative requests or idempotent repeats; metric help and tests updated. Post-review hardening added an explicit atomic transition flag so stale pre-read status and concurrent repeats cannot inflate the counter; lease-recovery cancellations remain in `worker_expired_leases_total` and are excluded by the metric help.
- Verification actually run:
  - `gofmt -l internal tests` — no output.
  - `go test ./...` — passed; DB-backed integration tests skipped because `TEST_DATABASE_URL`/`DATABASE_URL` are unset.
  - `go vet ./...` — no output.
  - `go test -race ./internal/worker ./internal/jobs ./internal/transport/http/middleware ./tests/integration` — passed.
  - `npm run format:check`, `npm run typecheck`, `npm run lint` — passed.
  - `npm test` — passed: 22 files, 49 tests. Two earlier runs under parallel load failed with `TestTimeoutError`; stabilization was completed in Phase 4.
  - `npm run build` — passed.
  - `npm audit --audit-level=moderate` — found 0 vulnerabilities.
  - `git diff --check` and `docker compose config --quiet` — no output.
  - `DOCKER_BUILDKIT=0 docker compose build dashboard` — passed.
  - `grep -R -l 'DJP_' web/dist` — no matches.

### Phase 4 — approved and implemented

- FE-002: frontend CI job added with `npm ci`, typecheck, lint, format check, tests, build, and moderate audit; Node 22 pinned in `web/.nvmrc`.
- FE-003: jsdom test timeout and worker concurrency configured centrally; Testing Library async timeout raised. `npm test` passed three consecutive times (22 files, 49 tests), including one run concurrent with typecheck/lint/build.
- FE-005: unused `createJob()` and `CreateJobRequest` removed, and the dead `POST /v1/jobs` line removed from the dashboard README.
- TEST-001: router-level tests added for cross-tenant rate-limit isolation, direct HTTP `scheduled_at` → `run_at` mapping, and `context.Canceled` → `408 request_canceled`.
- DOC-001/DOC-002: README now describes `Content-Type` accurately and documents the actual fail-closed webhook private-IP rule; `.env.example` matches.
- Operations: added `docs/PRODUCTION_CHECKLIST.md` and `deploy/local-simulation/compose.yaml`.
- Verification actually run:
  - `gofmt -l .`, `go vet ./...`, and `go test -race -count=1 ./...` — clean/pass; DB integration tests still skip without a database URL.
  - Frontend static gates and `npm audit --audit-level=moderate` — passed; 0 vulnerabilities.
  - `npm test` — three consecutive passes: 22 files, 49 tests; one run overlapped typecheck/lint/build.
  - YAML parse of `.github/workflows/ci.yml` — passed.
  - `docker compose -f deploy/local-simulation/compose.yaml -p djp-dashboard-sim config --quiet` — passed.
  - Local simulation with dummy tokens: root `200`, SPA fallback `200`, health `{"status":"ok"}`, API `401 invalid_api_key`, API and worker metrics `200`, direct API and direct API metrics `401`, dashboard user `nginx`, three injection rules, zero `DJP_` strings in served assets.
  - Simulation containers, network and volume removed; the pre-existing `durable-job-processor` stack remained running and unchanged.

### Post-review fixes — implemented and re-verified

- Throughput: a reachable metrics target with no sample for a counter now contributes a real zero; an unreachable target still invalidates the interval, and any unknown delta skips the whole point instead of charting a partial drop to zero. Regression coverage uses API-only and worker-only counters instead of putting every counter in both sources.
- BE-003: `CancelJob` returns an explicit `transitioned` flag from the atomic update paths; `Service.Cancel` no longer infers a transition from a stale pre-read status. Unit cases cover concurrent/implicit repeats with stale statuses; DB-gated integration cases assert immediate, cooperative, and repeated cancel flags.
- Documentation/config: corrected the production proxy statement, marked historical audit documents superseded, ignored all `web/.env*` variants except `web/.env.example`, clarified the default Compose stack's published ports, and removed the unused local-simulation volume.
- Verification actually run:
  - `gofmt -l .` and `git diff --check` — no output.
  - `go vet ./...` and `go test -race -count=1 ./...` — passed; DB integration tests still skip without a database URL.
  - `npm run format:check`, `npm run typecheck`, `npm run lint`, `npm run build` — passed.
  - `npm test` — passed: 22 files, 50 tests.
  - `npm audit --audit-level=moderate` — found 0 vulnerabilities.
  - `docker compose config --quiet` and simulation Compose config — clean.
  - `DOCKER_BUILDKIT=0 docker compose build dashboard` — passed.
  - `grep -R -l 'DJP_' web/dist` and relative-document-link scan — no matches/no broken links.

### Approved backend hardening follow-up — implemented and verified

- Approval: this backend work started only after explicit `PROCEED`. The three payload rules were fixed by explicit answers (`pdf`/`csv`; `net/mail.ParseAddress` with an exact plain address; absolute URI with scheme), and no further dead-code cleanup was performed.
- Cancel/recovery: `CancelJob` now uses one atomic `UPDATE` for queued/retry_wait and running jobs, so recovery cannot requeue a running job between two statements and invalidate a valid cancellation. The DB-gated race regression initially found jobs still `running` when recovery ran before the 50 ms leases expired; the test now repeats recovery until those leases expire, and the final run passes. Explicit `transitioned`/cooperative flags are preserved.
- Auth: `Authenticator.Authenticate` rejects nil metadata and revoked keys via `Active()` as defense-in-depth; added `TestAuthenticateRejectsRevokedKey`.
- Webhook egress: `newWebhookHTTPClient` clears inherited `DialTLSContext` and deprecated `DialTLS` dialers so HTTPS cannot bypass the validated dialer; added `TestWebhookClientClearsCustomTLSDialers`.
- Metrics: unknown metric names no longer create exported series; calls must use a registered name and the registered kind; added `TestMetricsIgnoreUnknownNames`.
- Public contract and UI: `dto.JobResponse` exposes the backend's existing `replayed_by` value; the frontend `Job` type, job details view, audit-log scope text, and READMEs were updated. No endpoint, status, or role claim was invented.
- Payload validation: `report.generate` accepts only `pdf` (default on blank) and `csv`; `email.send` requires an exact address accepted by `net/mail.ParseAddress` with no display name; `data.import` requires a parseable absolute URI with a host or opaque target. Unit, handler and DB-gated HTTP regressions were added.
- Documentation: README now records the terminal lease-token fence (including the deliberate absence of a `locked_until` condition), exact rate-limit middleware order and one-minute windows, shared-store versus in-memory fallback semantics, `replayed_by`, and the tightened payload rules.
- Verification actually run:
  - Targeted `go test -count=1` for `internal/auth`, `internal/handlers`, `internal/observability`, `internal/postgres`, `internal/transport/http`, and `dto` — passed.
  - DB-gated integration tests with a local disposable PostgreSQL DSN: `go test -count=1 ./tests/integration` — passed; then `go test -race -count=1 ./...` — passed, including `tests/integration`. No production credential was used or printed.
  - `gofmt -l .`, `go vet ./...`, and `git diff --check` — no output.
  - `npm run format:check`, `npm run typecheck`, `npm run lint`, and `npm run build` — passed.
  - `npm test -- --run` — passed: 26 files, 63 tests.
  - `npm audit --audit-level=moderate` — found 0 vulnerabilities.
  - `grep -R -l 'DJP_' web/dist` after the latest build — no output.
- Still `UNVERIFIED`: real HTTPS/NPM deployment, authenticated dashboard behavior with production credentials, live browser visual/keyboard flows, CLI runtime behavior, live worker stress behavior, and the running dashboard container's use of the newest built assets. The container was not rebuilt or redeployed, and no commit, push, or deployment was performed.

## Current approval state

- Phases 1 through 4, the post-review fixes, and the approved backend hardening follow-up are implemented but uncommitted.
- No further phase was requested or started after that follow-up; no commit, push, or deployment was performed.
- `web/`, `deploy/`, `docs/PRODUCTION_ARCHITECTURE.md`, `docs/PRODUCTION_CHECKLIST.md`, `docs/reviews/`, and `internal/transport/http/middleware/common_test.go` are untracked; other changes are modified but uncommitted.
- No real credential was used, printed, or stored; only placeholders and local test credentials were used.
