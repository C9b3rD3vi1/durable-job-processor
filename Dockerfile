# syntax=docker/dockerfile:1.7
#
# One multi-stage Dockerfile with a dedicated final image for each runtime target:
#   docker build --target api       -t durable-job-api .
#   docker build --target worker    -t durable-job-worker .
#   docker build --target migrate   -t durable-job-migrate .
#   docker build --target apikey    -t durable-job-apikey .
#   docker build --target dashboard -t durable-job-dashboard .
#
# All binaries are built once in the builder stage; each runtime stage copies
# only the binary it needs. The final images are static, non-root and include
# CA certificates so HTTPS webhook delivery works without extra setup.

FROM golang:1.26-alpine AS builder

WORKDIR /src

# Download modules first so source-only changes reuse the dependency layer.
COPY go.mod go.sum ./
RUN go mod download

COPY . .

RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/api ./cmd/api && \
    CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/worker ./cmd/worker && \
    CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/migrate ./cmd/migrate && \
    CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/apikey ./cmd/apikey

FROM alpine:3.21 AS runtime

RUN apk add --no-cache ca-certificates && \
    addgroup -S app && \
    adduser -S -G app app

WORKDIR /app

FROM runtime AS api

COPY --from=builder /out/api /usr/local/bin/api
USER app
EXPOSE 8080 9090
ENTRYPOINT ["/usr/local/bin/api"]

FROM runtime AS worker

COPY --from=builder /out/worker /usr/local/bin/worker
USER app
EXPOSE 9091
ENTRYPOINT ["/usr/local/bin/worker"]

FROM runtime AS migrate

COPY --from=builder /out/migrate /usr/local/bin/migrate
USER app
ENTRYPOINT ["/usr/local/bin/migrate"]

FROM runtime AS apikey

COPY --from=builder /out/apikey /usr/local/bin/apikey
USER app
ENTRYPOINT ["/usr/local/bin/apikey"]

# Optimized dashboard assets. Node is used only in this build stage; the final
# dashboard image contains static files served by Nginx, not a Node server.
FROM node:22-alpine AS web-builder

WORKDIR /web

COPY web/package.json web/package-lock.json ./
RUN npm ci

COPY web/ ./
RUN npm run build

FROM nginx:1.27-alpine AS dashboard

# The official Nginx entrypoint renders /etc/nginx/templates/*.template using
# runtime environment variables before starting the server. Credentials are
# injected there, never into the image or browser bundle.
RUN mkdir -p /var/cache/nginx /run /var/run && \
    chown -R nginx:nginx /run /var/run /var/cache/nginx /etc/nginx/conf.d /usr/share/nginx/html

COPY web/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=web-builder --chown=nginx:nginx /web/dist/ /usr/share/nginx/html/

ENV DJP_API_ORIGIN=http://api:8080 \
    DJP_METRICS_API_ORIGIN=http://api:9090 \
    DJP_METRICS_WORKER_ORIGIN=http://worker:9091 \
    DJP_API_TOKEN= \
    DJP_METRICS_TOKEN=

USER nginx
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=5s --retries=10 --start-period=10s \
    CMD wget -q -O /dev/null http://127.0.0.1:8080/
