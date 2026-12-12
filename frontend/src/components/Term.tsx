import type { ReactNode } from 'react'
import { GLOSSARY_BY_KEY } from '../lib/glossary'

// Dotted-underline jargon with a hover/focus definition from the shared glossary.
export default function Term({ k, children }: { k: string; children?: ReactNode }) {
  const entry = GLOSSARY_BY_KEY[k]
  if (!entry) return <>{children}</>
  return (
    <span tabIndex={0} className="group relative cursor-help underline decoration-slate-400 decoration-dotted underline-offset-4 outline-none">
      {children ?? entry.term}
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 w-64 -translate-x-1/2 rounded-lg border border-slate-200/80 bg-white p-3 text-left text-xs font-normal leading-5 text-slate-600 opacity-0 shadow-lg shadow-slate-900/5 transition-opacity group-hover:opacity-100 group-focus:opacity-100"
      >
        <span className="mb-0.5 block font-semibold text-slate-900">{entry.term}</span>
        {entry.body}
      </span>
    </span>
  )
}
