import type { ReactNode } from 'react'
import { NAV, type ViewKey } from './Sidebar'

// The one page title on every view. The headline should say what the data shows,
// not just name the page: the page name lives in the eyebrow above it.
export default function PageHeader({ view, title, description, meta, children }: {
  view: ViewKey
  title: ReactNode
  description?: ReactNode
  meta?: ReactNode
  children?: ReactNode
}) {
  const { label, section, icon: Icon } = NAV.find((n) => n.key === view)!
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-5">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-600 shadow-sm shadow-indigo-600/25">
        <Icon className="h-5 w-5 text-white" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="eyebrow text-indigo-600">{section} · {label}</div>
        <h1 className="mt-1.5 text-balance text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">{title}</h1>
        {description && <p className="mt-2 max-w-prose text-sm leading-6 text-slate-600">{description}</p>}
        {meta && <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">{meta}</div>}
        {children}
      </div>
    </div>
  )
}
