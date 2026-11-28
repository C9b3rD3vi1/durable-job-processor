import type { ComponentPropsWithoutRef, ReactElement } from 'react'
import { cn } from '@/lib/utils'

export function Card({ className, ...props }: ComponentPropsWithoutRef<'div'>): ReactElement {
  return (
    <div
      className={cn('rounded-xl border bg-card text-card-foreground shadow-panel', className)}
      {...props}
    />
  )
}

export function CardHeader({ className, ...props }: ComponentPropsWithoutRef<'div'>): ReactElement {
  return <div className={cn('flex flex-col gap-1 p-5', className)} {...props} />
}

export function CardTitle({ className, ...props }: ComponentPropsWithoutRef<'h3'>): ReactElement {
  return <h3 className={cn('text-sm font-semibold tracking-tight', className)} {...props} />
}

export function CardDescription({
  className,
  ...props
}: ComponentPropsWithoutRef<'p'>): ReactElement {
  return <p className={cn('text-sm text-muted-foreground', className)} {...props} />
}

export function CardContent({
  className,
  ...props
}: ComponentPropsWithoutRef<'div'>): ReactElement {
  return <div className={cn('p-5 pt-0', className)} {...props} />
}
