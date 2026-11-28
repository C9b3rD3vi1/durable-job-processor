import * as SeparatorPrimitive from '@radix-ui/react-separator'
import type { ComponentPropsWithoutRef, ElementRef, ReactElement, Ref } from 'react'
import { forwardRef } from 'react'
import { cn } from '@/lib/utils'

export const Separator = forwardRef(function Separator(
  {
    className,
    orientation = 'horizontal',
    decorative = true,
    ...props
  }: ComponentPropsWithoutRef<typeof SeparatorPrimitive.Root>,
  ref: Ref<ElementRef<typeof SeparatorPrimitive.Root>>,
): ReactElement {
  return (
    <SeparatorPrimitive.Root
      ref={ref}
      decorative={decorative}
      orientation={orientation}
      className={cn(
        'shrink-0 bg-border',
        orientation === 'horizontal' ? 'h-px w-full' : 'h-full w-px',
        className,
      )}
      {...props}
    />
  )
})
