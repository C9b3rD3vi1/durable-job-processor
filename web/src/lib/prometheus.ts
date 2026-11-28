export interface MetricSample {
  name: string
  labels: Record<string, string>
  value: number
}

export type PrometheusMetricType = 'counter' | 'gauge' | 'histogram' | 'summary' | 'unknown'

export interface MetricMetadata {
  name: string
  help: string | null
  type: PrometheusMetricType
}

export interface MetricCatalogEntry {
  name: string
  help: string | null
  type: PrometheusMetricType
  sampleNames: string[]
  samples: MetricSample[]
}

export interface ParsedMetrics {
  samples: MetricSample[]
  byName: Map<string, MetricSample[]>
  metadata: Map<string, MetricMetadata>
}

const HISTOGRAM_SUFFIXES = ['_bucket', '_sum', '_count'] as const

function parseNumericValue(raw: string): number {
  if (raw === '+Inf') return Number.POSITIVE_INFINITY
  if (raw === '-Inf') return Number.NEGATIVE_INFINITY
  if (raw === 'NaN') return Number.NaN
  return Number(raw)
}

function unescapeLabelValue(raw: string): string {
  return raw.replace(/\\([\\n"])/g, (_match, char: string) => {
    if (char === 'n') return '\n'
    return char
  })
}

function parseLabels(raw: string | undefined): Record<string, string> {
  if (!raw) return {}
  const labels: Record<string, string> = {}
  const matcher = /([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*"((?:\\.|[^"\\])*)"/g
  for (const match of raw.matchAll(matcher)) {
    labels[match[1]] = unescapeLabelValue(match[2])
  }
  return labels
}

function parseMetricType(raw: string): PrometheusMetricType {
  const normalized = raw.trim().toLowerCase()
  if (normalized === 'counter') return 'counter'
  if (normalized === 'gauge') return 'gauge'
  if (normalized === 'histogram') return 'histogram'
  if (normalized === 'summary') return 'summary'
  return 'unknown'
}

function metadataFor(name: string, parsed: ParsedMetrics): MetricMetadata {
  return parsed.metadata.get(name) ?? { name, help: null, type: 'unknown' }
}

function histogramBaseName(sampleName: string, parsed: ParsedMetrics): string {
  if (metadataFor(sampleName, parsed).type === 'histogram') {
    return sampleName
  }
  for (const suffix of HISTOGRAM_SUFFIXES) {
    if (!sampleName.endsWith(suffix)) continue
    const base = sampleName.slice(0, -suffix.length)
    if (metadataFor(base, parsed).type === 'histogram') {
      return base
    }
  }
  return sampleName
}

export function parsePrometheusText(text: string): ParsedMetrics {
  const samples: MetricSample[] = []
  const byName = new Map<string, MetricSample[]>()
  const metadata = new Map<string, MetricMetadata>()

  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim()
    if (!line) {
      continue
    }

    if (line.startsWith('#')) {
      const helpMatch = /^#\s+HELP\s+([a-zA-Z_:][a-zA-Z0-9_:]*)\s+(.*)$/.exec(line)
      if (helpMatch) {
        const name = helpMatch[1]
        const previous = metadata.get(name)
        metadata.set(name, {
          name,
          help: unescapeLabelValue(helpMatch[2]),
          type: previous?.type ?? 'unknown',
        })
        continue
      }

      const typeMatch = /^#\s+TYPE\s+([a-zA-Z_:][a-zA-Z0-9_:]*)\s+(\S+)/.exec(line)
      if (typeMatch) {
        const name = typeMatch[1]
        const previous = metadata.get(name)
        metadata.set(name, {
          name,
          help: previous?.help ?? null,
          type: parseMetricType(typeMatch[2]),
        })
        continue
      }

      continue
    }

    const match = /^([a-zA-Z_:][a-zA-Z0-9_:]*)(?:\{([^}]*)\})?\s+([^\s]+)(?:\s+\d+)?$/.exec(line)
    if (!match) {
      continue
    }

    const sample: MetricSample = {
      name: match[1],
      labels: parseLabels(match[2]),
      value: parseNumericValue(match[3]),
    }
    samples.push(sample)
    const existing = byName.get(sample.name)
    if (existing) {
      existing.push(sample)
    } else {
      byName.set(sample.name, [sample])
    }
  }

  return { samples, byName, metadata }
}

export function buildMetricCatalog(parsed: ParsedMetrics): MetricCatalogEntry[] {
  const grouped = new Map<string, MetricSample[]>()
  for (const name of parsed.metadata.keys()) {
    grouped.set(name, [])
  }

  for (const sample of parsed.samples) {
    const baseName = histogramBaseName(sample.name, parsed)
    const group = grouped.get(baseName)
    if (group) {
      group.push(sample)
    } else {
      grouped.set(baseName, [sample])
    }
  }

  return [...grouped.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([name, samples]) => {
      const meta = metadataFor(name, parsed)
      return {
        name,
        help: meta.help,
        type: meta.type,
        sampleNames: [...new Set(samples.map((sample) => sample.name))].sort((left, right) =>
          left.localeCompare(right),
        ),
        samples,
      }
    })
}

export function formatMetricLabels(sample: MetricSample): string {
  const labels = Object.entries(sample.labels).sort(([left], [right]) => left.localeCompare(right))
  if (labels.length === 0) return ''
  return `{${labels.map(([key, value]) => `${key}="${value}"`).join(', ')}}`
}

export function finiteSamples(parsed: ParsedMetrics, name: string): MetricSample[] {
  return (parsed.byName.get(name) ?? []).filter((sample) => Number.isFinite(sample.value))
}

export function sumSamples(parsed: ParsedMetrics, name: string): number | null {
  const samples = finiteSamples(parsed, name)
  if (samples.length === 0) return null
  return samples.reduce((total, sample) => total + sample.value, 0)
}

export function maxSamples(parsed: ParsedMetrics, name: string): number | null {
  const samples = finiteSamples(parsed, name)
  if (samples.length === 0) return null
  return samples.reduce((max, sample) => Math.max(max, sample.value), Number.NEGATIVE_INFINITY)
}

export function counterDelta(current: number | null, previous: number | null): number | null {
  if (current === null || previous === null) return null
  const delta = current - previous
  return delta >= 0 ? delta : null
}
