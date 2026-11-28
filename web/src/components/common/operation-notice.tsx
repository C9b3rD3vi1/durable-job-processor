import { CircleCheck, Info, TriangleAlert } from 'lucide-react'
import type { ReactElement } from 'react'
import { cn } from '@/lib/utils'

export interface OperationNotice {
  tone: 'success' | 'warning' | 'error'
  title: string
  detail: string
}

const toneClasses: Record<OperationNotice['tone'], string> = {
  success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  warning: 'border-amber-200 bg-amber-50 text-amber-800',
  error: 'border-rose-200 bg-rose-50 text-rose-800',
}

export function OperationNoticeView({ notice }: { notice: OperationNotice }): ReactElement {
  const Icon =
    notice.tone === 'success' ? CircleCheck : notice.tone === 'warning' ? Info : TriangleAlert

  return (
    <div
      className={cn(
        'mt-4 flex items-start gap-3 rounded-lg border p-3 text-sm',
        toneClasses[notice.tone],
      )}
      role={notice.tone === 'error' ? 'alert' : 'status'}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div>
        <p className="font-medium">{notice.title}</p>
        <p className="mt-1 text-xs leading-relaxed">{notice.detail}</p>
      </div>
    </div>
  )
}
