# Nginx Proxy Manager compatibility

The recommended production ingress is Nginx Proxy Manager (or an equivalent
TLS-terminating proxy) in front of the `dashboard` Compose service. The
dashboard container already performs static serving, path rewrites and
server-side bearer injection, so NPM only needs one host forward.

## Proxy host settings

| NPM field | Value |
|---|---|
| Domain Names | your dashboard hostname |
| Scheme | `http` |
| Forward Hostname / IP | `dashboard` |
| Forward Port | `8080` |
| Block Common Exploits | enabled |
| Websockets Support | not required |

Enable SSL in NPM with your certificate and force HTTPS. Do **not** configure
separate NPM locations for `/api` or `/api-metrics`; the dashboard container
handles those same-origin paths and injects the backend credentials.

NPM must strip or overwrite any client-supplied `X-Forwarded-Proto` header and
set it from the TLS connection it terminates. The dashboard forwards that header
to the Go API; it does not maintain its own trusted-proxy allowlist.

## Network requirement

NPM must reach the dashboard by container name. Attach the NPM container to the
Compose network (normally `durable-job-processor_default` for this project):

```bash
docker network connect durable-job-processor_default <npm-container>
```

If the Compose project name was overridden with `name:` in `compose.yaml` or
`-p/--project-name`, replace `durable-job-processor_default` with the actual
network name from `docker network ls`.

Then use `dashboard:8080` as the forward target. The host-side
`127.0.0.1:${DASHBOARD_PORT:-8081}:8080` binding is for local verification only;
NPM containers cannot reliably use a host loopback address.

## Secrets

Never paste `DJP_API_TOKEN`, `DJP_METRICS_TOKEN` or `METRICS_TOKEN` into NPM
configuration. They are passed to the dashboard container at runtime and are
used only for upstream `Authorization` headers. NPM credentials protect human
access to the dashboard; backend tenant and role still come from the injected
API key.

## Verification

From a client on the NPM network:

```bash
curl -sS -o /dev/null -w '%{http_code}\n' https://<dashboard-host>/
curl -sS https://<dashboard-host>/api/health/live
curl -sS -o /dev/null -w '%{http_code}\n' https://<dashboard-host>/api/v1/jobs
```

Expected: `200`, a real health response, and `200` while the dashboard's
injected API key is valid. A `401` means the injected key is absent or invalid,
or the request bypassed the dashboard proxy. No synthetic fallback response is
used.
