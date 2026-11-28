# Production readiness checklist

- Status: Phase 4 local simulation passed; a real HTTPS/NPM deployment remains `UNVERIFIED`.
- Authority: backend source defines API behavior; [`PRODUCTION_ARCHITECTURE.md`](PRODUCTION_ARCHITECTURE.md) is the target topology; Mermaid is the authoritative diagram source.
- Scope: the existing Go API, PostgreSQL, workers, and the same-origin Nginx dashboard. No new backend endpoint, role claim, or browser credential is introduced.

## Preconditions

1. An ingress (Nginx Proxy Manager or equivalent) terminates TLS and restricts who can reach the dashboard. The backend has no login/session model; use ingress authentication or a private network.
2. An API key is provisioned with `cmd/apikey` for the intended tenant and role. Every dashboard user behind this proxy shares that one backend identity.
3. `METRICS_TOKEN` is set. The dashboard receives `DJP_API_TOKEN` and `DJP_METRICS_TOKEN` only as runtime container configuration.
4. `VITE_API_BASE_URL` and `VITE_METRICS_BASE_URL` remain same-origin paths (`/api`, `/api-metrics`). The build rejects absolute values.
5. `APP_ENV` does not enable the webhook private-IP escape hatch unless it explicitly identifies a development environment and contains no production-like token.
6. Internal PostgreSQL, API metrics and worker metrics listeners stay loopback-only or on a private Docker network. The repository's default `compose.yaml` is a local-development stack and binds PostgreSQL and API ports on all host interfaces; do not reuse it unchanged for production.

## Build and image gates

| Gate | Command | Expected |
|---|---|---|
| Frontend static checks | `npm run typecheck && npm run lint && npm run format:check && npm test && npm run build && npm audit --audit-level=moderate` in `web/` | All pass; 0 vulnerabilities |
| Go checks | `gofmt -l .`, `go vet ./...`, `go test -race -count=1 ./...` | Clean/pass |
| Compose | `docker compose config --quiet` | Clean |
| Dashboard image | `DOCKER_BUILDKIT=0 docker compose build dashboard` | Builds non-root Nginx image |
| Token bundle scan | `grep -R -l 'DJP_' web/dist` | No matches |
| Docker context | Confirm `web/.env*` is ignored except the committed example | Scratch token file never enters the context |

## Local deployment simulation

Use the isolated Compose file so the running default stack is untouched:

```bash
DJP_API_TOKEN=dummy-local-token METRICS_TOKEN=dummy-local-metrics \
  docker compose -p djp-dashboard-sim \
  -f deploy/local-simulation/compose.yaml up -d --build --wait

curl -sS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:18081/
curl -sS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:18081/jobs
curl -sS http://127.0.0.1:18081/api/health/live
curl -sS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:18081/api/v1/jobs
curl -sS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:18081/api-metrics/api/metrics
curl -sS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:18081/api-metrics/worker/metrics

docker compose -p djp-dashboard-sim -f deploy/local-simulation/compose.yaml down -v --remove-orphans
```

Expected: `200`, `200`, `{"status":"ok"}`, `401`, `200`, `200`. The API `401` must be a real backend response (`invalid_api_key` when a dummy token is injected), never a synthetic UI fallback.

## Production verification

| Check | Command / action | Expected |
|---|---|---|
| SPA and assets | `curl https://<host>/` and `curl https://<host>/jobs` | `200`, same `index.html` for the fallback |
| API health | `curl https://<host>/api/health/live` | Real `{"status":"ok"}` |
| API authorization | `curl https://<host>/api/v1/jobs` without ingress access | Real `401`; no job data |
| API metrics | `curl https://<host>/api-metrics/api/metrics` | Prometheus text with the injected metrics token |
| Worker metrics | `curl https://<host>/api-metrics/worker/metrics` | Prometheus text with the injected metrics token |
| Browser storage | Inspect devtools application storage | No token, no `Authorization` header, no `DJP_*` value |
| Container identity | `docker compose exec dashboard id -un` | `nginx` |
| Injection rules | Inspect generated Nginx config | Exactly three server-side `Authorization` rules |
| TLS ingress | Browser and `curl` through NPM | HTTPS only; no plaintext dashboard exposure |

## Rollback

1. Stop the dashboard container or remove the NPM proxy host. Go API, worker, and PostgreSQL are unchanged by the dashboard deployment.
2. If an API key is rotated, update only the dashboard container's `DJP_API_TOKEN` runtime value and restart it. No image rebuild is required.
3. If a metrics token is rotated, update `METRICS_TOKEN` for the API/worker and the dashboard's injected metrics value together, then restart the affected services.

## Known limitation

All dashboard users share the injected API key, tenant, role, and quota. Per-user identity, logout, session expiry, and per-user audit attribution are not implemented and require new backend identity work. Ingress authentication controls human access but does not change backend authorization semantics.
