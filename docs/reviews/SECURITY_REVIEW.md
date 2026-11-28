# Security Review

> **Superseded.** This is a historical pre-remediation review and describes the working tree at the date below. The production proxy boundary and implemented fixes are recorded in [`REMEDIATION_PLAN.md`](REMEDIATION_PLAN.md) and [`../PRODUCTION_ARCHITECTURE.md`](../PRODUCTION_ARCHITECTURE.md). Do not use this document as the present deployment contract.

- Date: 2026-11-26
- Scope: `web/` dashboard source, Vite proxy configuration, and the backend auth/metrics behavior that the dashboard depends on.
- Method: source review plus grep for browser-side secret storage and unsafe rendering. No real tokens, credentials, or sensitive payloads were used or printed; only variable names are reported.
- Approval gate: no fixes applied.

## Security posture summary

The browser-side design is conservative. The dashboard does not store API keys, does not set `Authorization` headers itself, and does not render backend text as HTML. All data goes through same-origin proxy prefixes that inject credentials in the Vite Node process. Backend role checks are authoritative; the UI does not infer or cache a user role.

The dominant security gap is deployment: the only credential-injecting proxy is a Vite dev/preview feature. Shipping the built assets without an equivalent server-side proxy would either break authentication or force credentials into the browser.

| ID | Severity | Finding | Backend changes required |
|---|---|---|---|
| FE-001 | High | Production token-injection boundary is missing outside Vite dev/preview. | No API change; deployment/reverse-proxy required. Yes if implemented inside the Go API. |
| FE-008 | Low | `VITE_*` base URLs can be redirected off-origin and bypass injection. | No |
| FE-009 | High | Docker build context includes `web/.env.local`, exposing local dashboard tokens to builder layers/cache. | No |
| SEC-O1 | Info | Session activity persists bounded mutation metadata in `sessionStorage`; it is not an audit/security boundary. | No |

## Token and credential handling

### Verified controls

- `DJP_*` variables are loaded only by the Vite Node config via `loadEnv(mode, process.cwd(), '')` (`web/vite.config.ts:17-26`). Vite exposes only `VITE_*` variables to client code (`web/vite.config.ts:18-19`; `web/README.md:39`).
- `web/.env.example:1-10` contains only `VITE_API_BASE_URL`, `VITE_METRICS_BASE_URL`, origin URLs, and empty token placeholders; no real values are present.
- `bearerProxy()` sets `Authorization: Bearer <token>` on proxied requests (`web/vite.config.ts:7-15`) for `/api`, `/api-metrics/api`, and `/api-metrics/worker` (`web/vite.config.ts:28-49`).
- Grep of `web/src` found no `Authorization` header construction, no `DJP_*` references, no cookies, and no token storage. The only client-visible env variables are `VITE_API_BASE_URL` and `VITE_METRICS_BASE_URL` (`web/src/vite-env.d.ts:4-5`; `web/src/api/client.ts:65,108`).
- Browser storage use is limited to:
  - polling preference in `localStorage` under `djp.polling.mode` (`web/src/hooks/polling.ts:25-26`);
  - session activity in `sessionStorage` under `djp.session.activity.v1`, capped at 100 events (`web/src/hooks/sessionActivity.ts:22-23`).
- Backend `/v1/*` routes require bearer auth and derive tenant/role from the verified key, never from client input (`internal/transport/http/middleware/auth.go:20-54`; `internal/transport/http/handlers/jobs.go:32-40`). API keys are generated as random values with only a digest stored, and plaintext is shown once (`internal/auth/api_key.go:22-27,158-176`).
- The metrics handler uses constant-time bearer comparison when a token is configured (`internal/observability/metrics.go:370-377`). Configuration refuses non-loopback metrics exposure without a token (`internal/config/config.go:247-255`).
- API responses set `X-Content-Type-Options: nosniff` and `Cache-Control: no-store` (`internal/transport/http/middleware/common.go:13-19`).

### FE-001 — Missing production credential boundary

See `docs/reviews/FRONTEND_AUDIT.md` for full evidence. Relevant security facts:

- `bearerProxy()` is attached only to `server.proxy` and `preview.proxy` (`web/vite.config.ts:58-65`).
- Compose has no dashboard service (`compose.yaml:35-142`); Docker has no web target (`Dockerfile:36-60`); CI container matrix has no web target (`.github/workflows/ci.yml:116-176`).
- The backend router has no CORS middleware (`internal/transport/http/router.go:133-139`).

**Risk.** A production static deployment cannot reproduce the same-origin token injection. Direct browser-to-backend calls would require exposing a token to JavaScript or adding CORS plus a new auth design; neither is present.

**Recommendation.** Keep tokens server-side. Add a committed same-origin reverse-proxy/static-host layer for production, or explicitly keep the dashboard as a local dev prototype. Never move `DJP_API_TOKEN` or `DJP_METRICS_TOKEN` into `VITE_*`.

### FE-008 — Off-origin base URL foot-gun

`VITE_API_BASE_URL` and `VITE_METRICS_BASE_URL` are intentionally client-visible and default to same-origin proxy paths (`web/.env.example:1-3`; `web/src/api/client.ts:62-65,105-108`). Because bearer injection is attached to the Vite proxy keys, an absolute external base URL sends requests directly from the browser without the injected header.

**Risk.** Authentication failures are expected; the backend also lacks CORS, so the browser would block cross-origin reads. No secret is leaked by this misconfiguration, but it silently defeats the documented access model.

**Recommendation.** Document that both values must remain same-origin or point to an equivalent token-injecting proxy. Optionally reject absolute URLs at build/config time unless a different auth design is approved.

### FE-009 — Dashboard env file can enter Docker builder layers

**Evidence.** `.dockerignore:1-10` excludes root `.env` but not `web/`, `web/node_modules`, or `web/.env.local`. `Dockerfile:18-26` runs `COPY . .` into the Go builder stage. `web/README.md:32-37` directs developers to place `DJP_API_TOKEN` and `DJP_METRICS_TOKEN` in a local env file.

**Risk.** Even though no runtime image serves the dashboard, local dashboard tokens can be captured in builder-stage layers and build cache. Root `.env` is protected; the dashboard's env file is not.

**Recommendation.** Add `web/node_modules`, `web/dist`, and `web/.env*` to `.dockerignore`. If the dashboard is later given its own build stage, copy only source/manifest files needed for the build and never local env files.

**Backend changes required.** No. Docker build-context change required.

## Data exposure

- `JobResponse` deliberately omits payload, idempotency key, lease internals, creator key ID, actor identity, and `replayed_by` (`internal/transport/http/dto/job.go:20-40`). The frontend type mirrors only those public fields (`web/src/api/types.ts:12-30`) and explicitly labels missing data (`web/README.md:22,185-199`).
- No frontend page calls `POST /v1/jobs`; the unused `createJob()` API helper is the only place a payload request body could be built (`web/src/api/jobs.ts:61-77`). See FE-005.
- Cancel/replay requests send no body and no client-controlled tenant or actor field (`web/src/api/jobs.ts:79-93`; `internal/transport/http/handlers/jobs.go:193-230,245-282`).
- Session activity records action, job id/type, HTTP status, observed job status, cancel-requested flag, outcome, error code, and `error.message` (`web/src/components/jobs/job-operations.tsx:160-184`; `web/src/hooks/sessionActivity.ts:6-20`). Verified backend error messages are client-visible and generic (`internal/transport/http/handlers/jobs.go:297-320`); no payload or token is stored.

## Injection and rendering safety

- No `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `eval`, `new Function`, `javascript:`, or unsafe `target="_blank"` usage was found in `web/` by grep.
- `JsonViewer` stringifies data and renders it as a React text child inside `<pre><code>`; it does not parse HTML (`web/src/components/common/json-viewer.tsx:3-13`).
- Backend error text and metric text are rendered as React text, not HTML (`web/src/api/client.ts:78-87,105-118`; `web/src/components/common/operation-notice.tsx:24-32`).
- Job IDs are regex-validated as UUIDs before interpolation into paths (`web/src/api/jobs.ts:14-18,56-59,79-93`), and query parameters are encoded via `URLSearchParams` (`web/src/api/jobs.ts:31-46`). These are UX guards; backend validation remains authoritative.
- Prometheus parsing handles escaped label values and numeric special cases as text/numbers; no HTML transformation was found (`web/src/lib/prometheus.ts:31-48,190-200`).

## Authorization model

- Replay is offered only for `dead` jobs in the UI, but the UI does **not** infer whether the caller is an operator. The backend route wraps replay in `RequireRole(auth.RoleOperator)` and the handler returns `403 forbidden` for non-operators (`internal/transport/http/router.go:97-99`; `internal/transport/http/handlers/jobs.go:253-255`). The dialog states this explicitly (`web/src/components/jobs/job-operations.tsx:199-202`).
- Cancel is offered for non-terminal statuses (`web/src/components/jobs/job-operations.tsx:113-114`); backend state/tenant checks decide the actual result (`internal/transport/http/handlers/jobs.go:193-230`).
- Tenant isolation comes from the authenticated key; the UI never sends a tenant header or field (`internal/transport/http/handlers/jobs.go:32-40,67,119,137-147`).

## SEC-O1 — Session activity is not an audit trail

The Audit Logs page is backed by a browser-session store (`web/src/hooks/sessionActivity.ts:22-23,50-59,79-87`) and records only responses to cancel/replay mutations (`web/src/components/jobs/job-operations.tsx:154-186`). It is explicitly labeled as session-local in the UI (`web/src/pages/AuditLogsPage.tsx:1-181`; `web/README.md:129`). It provides no server-side accountability, cannot be trusted for compliance, and disappears with the browser session. It should not be described as a security log.

## Backend security observations (out of scope)

- Prometheus exposition is protected by a bearer token when enabled, and non-loopback binding without a token is rejected at startup (`internal/observability/metrics.go:361-385`; `internal/config/config.go:247-255`).
- API telemetry labels use method/route/status and do not log request bodies (`internal/observability/metrics.go:82`; `internal/transport/http/middleware/common.go:22-33`).
- Backend defects found during source review are recorded separately in `docs/reviews/REMEDIATION_PLAN.md` and require separate approval; none were changed.

## `UNVERIFIED`

- Live behavior with real `DJP_API_TOKEN` / `DJP_METRICS_TOKEN`: authorization success/failure, role-dependent replay, rate-limit `Retry-After`, and authenticated metric values.
- Cross-tenant HTTP rate-limit isolation is `UNVERIFIED` at router level (`internal/transport/http/router_test.go:516-556`), though SQL counters are tenant-keyed and repository-tested.
- All DB-backed integration tests skip without `TEST_DATABASE_URL` / `DATABASE_URL` (`tests/integration/jobs_api_test.go:29-39`).
- CLI runtime behavior is `UNVERIFIED`; no `cmd/**/*_test.go` files exist.
- Production token injection: no production dashboard deployment exists.
- Browser storage behavior under real user sessions and cross-tab use.
- No secret value was printed, stored, or used in this review.
