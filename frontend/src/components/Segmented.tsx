import { cn } from '../lib/utils'

interface SegmentedProps<T extends string> {
  id?: string
  options: { value: T; label: string }[]
  value: T
  onChange: (v: T) => void
  className?: string
}

export default function Segmented<T extends string>({ options, value, onChange, className }: SegmentedProps<T>) {
  return (
    <div className={cn('inline-flex rounded-lg border border-slate-200/80 bg-slate-100/70 p-0.5', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'rounded-md px-3 py-1 text-xs font-medium transition-colors',
            value === o.value ? 'bg-white text-indigo-600 shadow-sm ring-1 ring-slate-200/80' : 'text-slate-500 hover:text-slate-900',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
