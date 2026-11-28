# Production Architecture

- Status: Phase 1–4 definition and local implementation, plus the approved backend hardening follow-up. The dashboard image, Nginx proxy service, Compose wiring, CI gate and local simulation are present; live HTTPS termination and authenticated production behavior depend on an external TLS ingress and real credentials.
- Authority: backend source defines the API contract. Mermaid is the authoritative diagram source; the DOCX/SVG/PNG files are presentation copies.
- Security rule: privileged credentials stay server-side. The browser never receives `DJP_*` values and never sets an `Authorization` header.

## Source-verified current architecture

- The Go API serves only JSON routes and health probes; it serves no static assets and has no SPA fallback (`internal/transport/http/router.go:93-131`).
- `POST/GET /v1/jobs`, `GET /v1/jobs/{id}`, cancel and replay are behind bearer authentication; replay additionally requires the `operator` role (`internal/transport/http/router.go:93-99`, `internal/transport/http/middleware/auth.go:20-73`).
- Tenant and role are derived from the verified API key, never from browser input (`internal/transport/http/middleware/auth.go:50-51`, `internal/transport/http/handlers/jobs.go`).
- API keys are opaque `djp_` values; only SHA-256 digests are stored and plaintext is shown once (`internal/auth/api_key.go`). There is no login endpoint, session store, cookie, JWT, logout endpoint, or expiry column.
- Metrics are exposed as Prometheus text on two separate listeners: API `:9090` and worker `:9091` (`cmd/api/main.go:101-119`, `cmd/worker/main.go:89-107`). A non-loopback bind requires `METRICS_TOKEN` (`internal/config/config.go:247-255`).
- The router has no CORS support (`internal/transport/http/router.go:133-139`), so the dashboard must remain same-origin with its API/proxy paths.
- The dashboard source is in `web/`. Production uses the non-root Nginx `dashboard` target (`Dockerfile`, `web/nginx.conf.template`), which serves the built assets and injects bearer tokens server-side. Vite `server`/`preview` inject the same tokens for local development only; neither is a production deployment path.
- Forwarded-proto trust: `web/nginx.conf.template` maps `X-Forwarded-Proto` from the incoming request. The TLS-terminating ingress must strip or overwrite any client-supplied value before forwarding to `dashboard:8080`. This is an ingress policy requirement; the dashboard container does not maintain a trusted-proxy allowlist.
- Compose now ships `postgres`, `migrate`, `apikey`, `api`, `worker`, `dashboard`, `prometheus` and `grafana`. Dockerfile runtime targets are `api`, `worker`, `migrate`, `apikey` and `dashboard`; the dashboard stage builds optimized assets with Node and serves them with Nginx.

## Source-verified backend semantics relevant to the dashboard

- Terminal job writes require `status = 'running'` and the claim's `lease_token`; cooperative cancel finalization also requires `cancel_requested_at`. `locked_until` is deliberately not part of the terminal fence, so a late result from the correct token holder is accepted after lease expiry. Heartbeat and recovery use the lease deadline instead.
- Rate limiting runs after authentication. `POST /v1/jobs` checks the one-minute `submission` budget and then the one-minute `request` budget; other authenticated routes check only `request`, with replay's operator-role check after the limiter. Counters are shared in PostgreSQL when a store is configured and fall back to process-local windows otherwise; a store outage denies the request with `503 rate_limiter_unavailable`.
- Built-in payload validation accepts `pdf`/`csv` for `report.generate` (`pdf` default), an exact plain address accepted by `net/mail.ParseAddress` for `email.send`, and an absolute URI with a scheme and host or opaque target for `data.import`.
- `JobResponse` includes `replayed_by` (the API key name that performed a replay) on replayed records. No audit-history, per-user identity, or payload-inspection endpoint exists.

## Target request flow

```mermaid
flowchart TD
  Internet[INTERNET] -->|HTTPS| Proxy[NGINX / REVERSE PROXY]
  Proxy -->|static optimized assets| Assets[React production build]
  Proxy -->|/api/* rewrite + server-side bearer injection| API[Go API]
  Proxy -->|/api-metrics/api/* rewrite + metrics bearer injection| APIMetrics[API metrics listener]
  Proxy -->|/api-metrics/worker/* rewrite + metrics bearer injection| WorkerMetrics[Worker metrics listener]
  API -->|authenticated business logic| PG[(PostgreSQL)]
  Worker[Workers / Scheduler] -->|claims, heartbeats, retries| PG
  APIMetrics -.-> API
  WorkerMetrics -.-> Worker
```

The browser origin is the reverse-proxy origin. Static assets, JSON API and metrics text are all reached through same-origin paths; no cross-origin request is required.

## Required proxy routes

The dashboard defaults are `VITE_API_BASE_URL=/api` and `VITE_METRICS_BASE_URL=/api-metrics` (`web/.env.example:1-3`). The proxy must implement:

| Browser path | Upstream | Rewrite | Credential action |
|---|---|---|---|
| `/api/v1/...` | Go API `HTTP_ADDR` | strip `/api` | inject `Authorization: Bearer <DJP_API_TOKEN>` server-side |
| `/api/health/...` | Go API `HTTP_ADDR` | strip `/api` | same injection is harmless; health routes are public |
| `/api-metrics/api/metrics` | API metrics listener | strip `/api-metrics/api` | inject `Authorization: Bearer <DJP_METRICS_TOKEN>` server-side |
| `/api-metrics/worker/metrics` | Worker metrics listener | strip `/api-metrics/worker` | inject `Authorization: Bearer <DJP_METRICS_TOKEN>` server-side |
| everything else | React `dist/` | SPA fallback to `index.html` | no credential injection |

The two `/api-metrics/*` rules must be evaluated before `/api/*`, matching the existing Vite ordering (`web/vite.config.ts:28-29`).

## Credential boundary

- **Browser:** only same-origin `VITE_*` base paths; no token, no `Authorization` header, no token in `localStorage` or `sessionStorage`.
- **Reverse proxy:** holds the API key and metrics token as server-side runtime configuration; injects headers after path rewrite; never returns them to the client; terminates TLS.
- **Go backend:** validates the bearer key, derives tenant and role, and enforces owner/operator authorization. The UI never submits tenant, role or actor identity.
- **Static assets:** built with `npm run build`; `dist/` is served by the proxy, not by Vite. Phase 1 build-time validation rejects absolute `VITE_API_BASE_URL` or `VITE_METRICS_BASE_URL` values because they would bypass the injecting proxy.

### Known identity limitation

All dashboard users behind this proxy would share one backend API key, therefore one tenant, role and quota. The backend cannot distinguish dashboard users or invalidate a browser session because it has no session model. This is acceptable only for a trusted operator tool behind ingress authentication or a private network. Per-user login/logout, session expiry and per-user audit attribution require new backend identity work and are **not** implemented by this architecture.

Decision: keep the single injected key and require ingress authentication or private-network restriction. Do not present dashboard activity as per-user audit history; the API audit fields record key-based actor identity only.

## Deviations from the requested diagram

- The requested diagram shows a distinct React server hop. The target serves React as static assets from the same reverse proxy that performs API routing; no Node application server is required in production.
- HTTPS is terminated at NGINX/reverse proxy. The Go listeners remain plaintext on an internal Docker network because they have no TLS configuration.
- Metrics are not on the main API router; they need two extra upstream paths rather than one `/api/metrics` route.
- There is no backend login/session endpoint. Ingress-level authentication can protect dashboard access, but backend authorization remains scoped to the injected API key.

## Nginx Proxy Manager compatibility

Nginx Proxy Manager remains the recommended TLS terminator. It forwards one
host to `dashboard:8080`; it does not need its own API/metrics location rules
because the dashboard container rewrites those paths and injects the upstream
bearer headers. NPM must share the Compose network so container-name routing
works. See [`deploy/nginx-proxy-manager/README.md`](../deploy/nginx-proxy-manager/README.md)
for exact settings. The dashboard itself listens on plaintext HTTP on an
internal Docker network; external HTTPS is provided by NPM.

## Deployment invariants for later phases

- Optimized static assets only; no Vite dev server or dev proxy in production.
- Internal API, metrics, PostgreSQL, Prometheus and Grafana ports are not published unnecessarily.
- Container images remain minimal and non-root; secrets are injected at runtime, not baked into layers.
- Health checks, restart policies and an internal Docker network are added without breaking existing Compose/Nginx Proxy Manager compatibility.
- Built bundles are scanned for `DJP_` names/values; Docker contexts exclude `web/.env*` except `.env.example`.
- Static, SPA and proxied responses carry `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options` and the same-origin `Content-Security-Policy`; `style-src` permits inline styles because the dashboard uses dynamic inline widths and chart styles.

## Phase 1 and Phase 2 status

Applied in Phase 1:

- Docker build context excludes dashboard env files, `node_modules`, `dist` and coverage output.
- Vite config rejects off-origin client base URLs.
- Root/web docs and the roadmap point to this architecture.

Applied in Phase 2:

- `Dockerfile` adds a `dashboard` target: Node build stage, Nginx runtime stage, non-root user, runtime envsubst template.
- `compose.yaml` adds the `dashboard` service with loopback-only host binding, health check, restart policy and internal upstreams.
- `web/nginx.conf.template` serves static assets, performs SPA fallback, rewrites `/api` and `/api-metrics`, and injects tokens server-side.
- CI container matrix builds the `dashboard` image.
- NPM compatibility is documented for TLS termination and container-name forwarding.

Applied in Phase 4:

- Frontend CI job and a pinned Node version.
- Deterministic test configuration for jsdom under parallel load.
- Local deployment simulation with dummy tokens, documented in [`deploy/local-simulation/compose.yaml`](../deploy/local-simulation/compose.yaml).
- Operational ready/deploy/verify/rollback gates in [`PRODUCTION_CHECKLIST.md`](PRODUCTION_CHECKLIST.md).

Still `UNVERIFIED` in a real production environment: external HTTPS termination, authenticated dashboard behavior with a valid API key, live metric values, per-user identity behavior, and any NPM instance outside this repository. Local HTTP proxy/health verification is described in the production checklist.
