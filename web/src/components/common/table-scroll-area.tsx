import type { ReactElement, ReactNode } from 'react'

export function TableScrollArea({
  label,
  children,
}: {
  label: string
  children: ReactNode
}): ReactElement {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className="overflow-x-auto rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      {children}
    </div>
  )
}
