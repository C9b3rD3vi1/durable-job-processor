import type { ErrorEnvelope } from './types'

export interface ApiResponse<T> {
  data: T
  status: number
  headers: Headers
}

export interface ApiErrorOptions {
  status: number
  code: string
  headers?: Headers
  retryAfter?: string | null
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly headers: Headers
  readonly retryAfter: string | null

  constructor(message: string, options: ApiErrorOptions) {
    super(message)
    this.name = 'ApiError'
    this.status = options.status
    this.code = options.code
    this.headers = options.headers ?? new Headers()
    this.retryAfter = options.retryAfter ?? this.headers.get('Retry-After')
  }
}

function isErrorEnvelope(value: unknown): value is ErrorEnvelope {
  if (typeof value !== 'object' || value === null || !('error' in value)) {
    return false
  }
  const error = (value as { error: unknown }).error
  if (typeof error !== 'object' || error === null) {
    return false
  }
  const body = error as { code?: unknown; message?: unknown }
  return typeof body.code === 'string' && typeof body.message === 'string'
}

function resolveUrl(base: string, path: string): string {
  const normalizedBase = base.replace(/\/$/, '')
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  return `${normalizedBase}${normalizedPath}`
}

async function readBody(response: Response): Promise<{ text: string; json: unknown }> {
  const text = await response.text()
  if (!text) {
    return { text, json: undefined }
  }
  try {
    return { text, json: JSON.parse(text) as unknown }
  } catch {
    return { text, json: undefined }
  }
}

export async function fetchJson<T>(
  path: string,
  init: RequestInit = {},
  base: string = import.meta.env.VITE_API_BASE_URL || '/api',
): Promise<ApiResponse<T>> {
  const headers = new Headers(init.headers)
  if (init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const response = await fetch(resolveUrl(base, path), {
    ...init,
    headers,
  })
  const { text, json } = await readBody(response)

  if (!response.ok) {
    const message = isErrorEnvelope(json)
      ? json.error.message
      : text || `Request failed with status ${response.status}`
    const code = isErrorEnvelope(json) ? json.error.code : `http_${response.status}`
    throw new ApiError(message, {
      status: response.status,
      code,
      headers: response.headers,
    })
  }

  if (json === undefined) {
    throw new ApiError('Response was not valid JSON', {
      status: response.status,
      code: 'invalid_response',
      headers: response.headers,
    })
  }

  return {
    data: json as T,
    status: response.status,
    headers: response.headers,
  }
}

export async function fetchText(
  path: string,
  init: RequestInit = {},
  base: string = import.meta.env.VITE_METRICS_BASE_URL || '/api-metrics',
): Promise<string> {
  const response = await fetch(resolveUrl(base, path), init)
  if (!response.ok) {
    const text = await response.text()
    throw new ApiError(text || `Request failed with status ${response.status}`, {
      status: response.status,
      code: `http_${response.status}`,
      headers: response.headers,
    })
  }
  return response.text()
}
