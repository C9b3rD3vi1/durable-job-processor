import type { ComponentPropsWithoutRef, ReactElement } from 'react'
import { cn } from '@/lib/utils'

export function Skeleton({ className, ...props }: ComponentPropsWithoutRef<'div'>): ReactElement {
  return <div className={cn('animate-pulse rounded-md bg-muted', className)} {...props} />
}
