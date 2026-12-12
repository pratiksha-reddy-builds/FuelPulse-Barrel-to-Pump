import type { HTMLAttributes } from 'react'
import { cn } from '../../lib/utils'

const TONES = {
  neutral: 'bg-slate-100 text-slate-600',
  up: 'bg-rose-50 text-rose-700',
  down: 'bg-emerald-50 text-emerald-700',
  primary: 'bg-indigo-50 text-indigo-700',
  warning: 'bg-amber-50 text-amber-700',
} as const

export function Badge({ className, tone = 'neutral', ...props }: HTMLAttributes<HTMLSpanElement> & { tone?: keyof typeof TONES }) {
  return (
    <span
      className={cn('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium tabular-nums', TONES[tone], className)}
      {...props}
    />
  )
}
