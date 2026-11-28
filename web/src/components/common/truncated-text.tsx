import type { ReactElement } from 'react'

export function TruncatedText({
  value,
  maxChars = 120,
}: {
  value: string | null | undefined
  maxChars?: number
}): ReactElement {
  if (!value) {
    return <span className="text-muted-foreground">—</span>
  }

  if (value.length <= maxChars) {
    return <span className="text-muted-foreground">{value}</span>
  }

  return (
    <details className="max-w-xs">
      <summary
        className="cursor-pointer truncate text-muted-foreground"
        aria-label={`Show full text: ${value}`}
      >
        {value.slice(0, maxChars)}…
      </summary>
      <pre className="mt-2 whitespace-pre-wrap break-words rounded-lg bg-muted p-2 text-xs text-foreground">
        {value}
      </pre>
    </details>
  )
}
