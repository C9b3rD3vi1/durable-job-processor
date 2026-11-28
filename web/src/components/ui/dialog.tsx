import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import type { ComponentPropsWithoutRef, ElementRef, ReactElement, Ref } from 'react'
import { forwardRef } from 'react'
import { cn } from '@/lib/utils'

export const Dialog = DialogPrimitive.Root
export const DialogClose = DialogPrimitive.Close

export const DialogTitle = forwardRef(function DialogTitle(
  { className, ...props }: ComponentPropsWithoutRef<typeof DialogPrimitive.Title>,
  ref: Ref<ElementRef<typeof DialogPrimitive.Title>>,
): ReactElement {
  return (
    <DialogPrimitive.Title
      ref={ref}
      className={cn('text-base font-semibold tracking-tight', className)}
      {...props}
    />
  )
})

export const DialogDescription = forwardRef(function DialogDescription(
  { className, ...props }: ComponentPropsWithoutRef<typeof DialogPrimitive.Description>,
  ref: Ref<ElementRef<typeof DialogPrimitive.Description>>,
): ReactElement {
  return (
    <DialogPrimitive.Description
      ref={ref}
      className={cn('mt-1.5 text-sm text-muted-foreground', className)}
      {...props}
    />
  )
})

export const DialogContent = forwardRef(function DialogContent(
  { className, children, ...props }: ComponentPropsWithoutRef<typeof DialogPrimitive.Content>,
  ref: Ref<ElementRef<typeof DialogPrimitive.Content>>,
): ReactElement {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-zinc-950/50 backdrop-blur-sm data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
      <DialogPrimitive.Content
        ref={ref}
        className={cn(
          'fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-xl border bg-card p-6 shadow-lg duration-200 focus:outline-none data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95',
          className,
        )}
        {...props}
      >
        {children}
        <DialogPrimitive.Close
          className="absolute right-4 top-4 rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Close"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
})
