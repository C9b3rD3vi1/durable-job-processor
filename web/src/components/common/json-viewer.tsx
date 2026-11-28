import type { ReactElement } from 'react'

export function JsonViewer({ value }: { value: unknown }): ReactElement {
  let rendered: string
  try {
    rendered = JSON.stringify(value, null, 2)
  } catch {
    rendered = String(value)
  }
  return (
    <pre className="max-h-96 overflow-auto rounded-lg border bg-slate-950 p-4 text-xs leading-relaxed text-slate-100">
      <code>{rendered}</code>
    </pre>
  )
}
