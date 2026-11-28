import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type ProxyOptions } from 'vite'
import { assertSameOriginBaseUrl } from './src/lib/same-origin-url.js'

const srcDir = fileURLToPath(new URL('./src', import.meta.url))

function bearerProxy(token: string): ProxyOptions['configure'] {
  return (proxy) => {
    proxy.on('proxyReq', (proxyReq) => {
      if (token) {
        proxyReq.setHeader('Authorization', `Bearer ${token}`)
      }
    })
  }
}

export default defineConfig(({ mode }) => {
  // Prefix "" loads server-only variables into Vite config. Vite still exposes
  // only VITE_* variables to client code, so API tokens are never bundled.
  const env = loadEnv(mode, process.cwd(), '')

  assertSameOriginBaseUrl('VITE_API_BASE_URL', env.VITE_API_BASE_URL)
  assertSameOriginBaseUrl('VITE_METRICS_BASE_URL', env.VITE_METRICS_BASE_URL)

  const apiOrigin = env.DJP_API_ORIGIN || 'http://127.0.0.1:8080'
  const apiToken = env.DJP_API_TOKEN || ''
  const metricsApiOrigin = env.DJP_METRICS_API_ORIGIN || 'http://127.0.0.1:9092'
  const metricsWorkerOrigin = env.DJP_METRICS_WORKER_ORIGIN || 'http://127.0.0.1:9093'
  const metricsToken = env.DJP_METRICS_TOKEN || ''

  // Specific metrics prefixes must precede /api; Vite matches the first
  // matching proxy key and /api is a prefix of /api-metrics.
  const proxy = {
    '/api-metrics/api': {
      target: metricsApiOrigin,
      changeOrigin: true,
      rewrite: (path: string) => path.replace(/^\/api-metrics\/api/, ''),
      configure: bearerProxy(metricsToken),
    },
    '/api-metrics/worker': {
      target: metricsWorkerOrigin,
      changeOrigin: true,
      rewrite: (path: string) => path.replace(/^\/api-metrics\/worker/, ''),
      configure: bearerProxy(metricsToken),
    },
    '/api': {
      target: apiOrigin,
      changeOrigin: true,
      rewrite: (path: string) => path.replace(/^\/api/, ''),
      configure: bearerProxy(apiToken),
    },
  }

  return {
    plugins: [react()],
    resolve: {
      alias: {
        '@': srcDir,
      },
    },
    server: {
      port: 5173,
      proxy,
    },
    preview: {
      port: 4173,
      proxy,
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      css: false,
      // jsdom creation dominates this suite. Bound worker concurrency so a
      // parallel typecheck/lint/build cannot exhaust the runner's timeout,
      // and keep one explicit timeout for all tests instead of ad-hoc waits.
      maxWorkers: 4,
      testTimeout: 20_000,
      hookTimeout: 20_000,
    },
  }
})
