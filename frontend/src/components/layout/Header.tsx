import { useEffect, useRef, useState } from 'react'
import { Calendar, Check, ChevronDown, ChevronRight, Download, MessageSquareText } from 'lucide-react'
import { Button } from '../ui/button'
import { cn, downloadCsv } from '../../lib/utils'
import { COVERAGE_END, COVERAGE_START, RANGE_PRESETS, useApp } from '../../context/AppContext'
import { NAV, type ViewKey } from './Sidebar'

const fmt = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

function DateFilter() {
  const { range, setRange } = useApp()
  const [open, setOpen] = useState(false)
  const [custom, setCustom] = useState({ start: range.start, end: range.end })
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false)
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  return (
    <div ref={ref} className="relative">
      <Button variant="secondary" onClick={() => setOpen((o) => !o)} className="tabular-nums">
        <Calendar className="h-4 w-4 text-slate-400" />
        <span className="hidden sm:inline">{fmt(range.start)} – {fmt(range.end)}</span>
        <span className="sm:hidden">{range.label}</span>
        <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
      </Button>
      {open && (
        <div className="absolute right-0 top-11 z-40 w-72 rounded-xl border border-slate-200/80 bg-white p-1.5 shadow-lg shadow-slate-900/5">
          {RANGE_PRESETS.map((p) => (
            <button
              key={p.key}
              onClick={() => { setRange(p); setOpen(false) }}
              className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"
            >
              {p.label}
              {range.key === p.key && <Check className="h-4 w-4 text-indigo-600" />}
            </button>
          ))}
          <div className="mt-1 border-t border-slate-100 p-2">
            <div className="mb-2 text-[11px] font-medium uppercase tracking-wider text-slate-400">Custom range</div>
            <div className="flex items-center gap-2">
              {(['start', 'end'] as const).map((k) => (
                <input key={k} type="date" min={COVERAGE_START} max={COVERAGE_END} value={custom[k]}
                  onChange={(e) => setCustom((c) => ({ ...c, [k]: e.target.value }))}
                  className="w-full rounded-md border border-slate-200 px-2 py-1 text-xs tabular-nums text-slate-700" />
              ))}
            </div>
            <Button variant="primary" size="sm" className="mt-2 w-full" disabled={!custom.start || !custom.end || custom.start >= custom.end}
              onClick={() => { setRange({ key: 'custom', label: 'Custom', ...custom }); setOpen(false) }}>
              Apply
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

export default function Header({ view, onChange, onAsk }: { view: ViewKey; onChange: (v: ViewKey) => void; onAsk: () => void }) {
  const { exportRef } = useApp()
  const page = NAV.find((n) => n.key === view)!

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur">
      <div className="flex h-16 items-center gap-4 px-6 lg:px-8">
        {/* Breadcrumb only: the page's real title is its PageHeader */}
        <nav aria-label="Breadcrumb" className="flex min-w-0 flex-1 items-center gap-1.5 text-sm">
          <span className="hidden text-slate-400 sm:inline">{page.section}</span>
          <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-slate-300 sm:block" />
          <span className="truncate font-medium text-slate-900">{page.label}</span>
        </nav>
        {view !== 'overview' && view !== 'learn' && (
          <>
            <DateFilter />
            <Button
              variant="primary"
              onClick={() => {
                const exp = exportRef.current
                if (exp) downloadCsv(exp.filename, exp.rows())
              }}
            >
              <Download className="h-4 w-4" />
              <span className="hidden sm:inline">Export CSV</span>
            </Button>
          </>
        )}
        <Button variant="secondary" onClick={onAsk} aria-label="Ask FuelPulse">
          <MessageSquareText className="h-4 w-4 text-indigo-600" />
          <span className="hidden sm:inline">Ask FuelPulse</span>
        </Button>
      </div>
      {/* Mobile nav: the sidebar is hidden below lg */}
      <nav className="flex gap-1 overflow-x-auto border-t border-slate-100 px-4 py-2 lg:hidden">
        {NAV.map(({ key, label }) => (
          <button key={key} onClick={() => onChange(key)}
            className={cn('shrink-0 rounded-md px-3 py-1.5 text-xs font-medium', view === key ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600')}>
            {label}
          </button>
        ))}
      </nav>
    </header>
  )
}
