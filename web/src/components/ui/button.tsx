import { Slot } from '@radix-ui/react-slot'
import type { VariantProps } from 'class-variance-authority'
import type { ComponentPropsWithoutRef, ReactElement, Ref } from 'react'
import { forwardRef } from 'react'
import { cn } from '@/lib/utils'
import { buttonVariants } from './button-variants'

export interface ButtonProps
  extends ComponentPropsWithoutRef<'button'>, VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

export const Button = forwardRef(function Button(
  { className, variant, size, asChild = false, ...props }: ButtonProps,
  ref: Ref<HTMLButtonElement>,
): ReactElement {
  const Component = asChild ? Slot : 'button'
  return (
    <Component className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
  )
})
