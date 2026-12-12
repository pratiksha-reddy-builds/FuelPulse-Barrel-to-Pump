import { Database, Fuel, GraduationCap, LayoutDashboard, Layers, LineChart, Route } from 'lucide-react'
import { cn } from '../../lib/utils'

export type ViewKey = 'overview' | 'explorer' | 'anatomy' | 'trip' | 'learn'

export const NAV: { key: ViewKey; label: string; section: 'Analytics' | 'Learn'; icon: typeof LineChart; description: string }[] = [
  { key: 'overview', label: 'Overview', section: 'Analytics', icon: LayoutDashboard, description: 'This week in U.S. fuel markets' },
  { key: 'explorer', label: 'Market Explorer', section: 'Analytics', icon: LineChart, description: 'Regional retail prices vs. crude' },
  { key: 'anatomy', label: 'Pump Anatomy', section: 'Analytics', icon: Layers, description: 'Where every dollar of a gallon goes' },
  { key: 'trip', label: 'Trip & Fleet Lab', section: 'Analytics', icon: Route, description: 'Route and fleet fuel cost' },
  { key: 'learn', label: 'Fuel 101', section: 'Learn', icon: GraduationCap, description: 'Fuel pricing explained, no background needed' },
]

export default function Sidebar({ active, onChange }: { active: ViewKey; onChange: (v: ViewKey) => void }) {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-slate-200/80 bg-white lg:flex">
      <div className="flex h-16 items-center gap-2.5 border-b border-slate-200/80 px-5">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600">
          <Fuel className="h-4 w-4 text-white" />
        </div>
        <div className="leading-tight">
          <div className="text-[15px] font-semibold tracking-tight text-slate-900">FuelPulse</div>
          <div className="text-[11px] font-medium text-slate-500">Barrel to Pump</div>
        </div>
      </div>

      <nav className="flex-1 space-y-0.5 p-3">
        {NAV.map(({ key, label, section, icon: Icon }, i) => (
          <div key={key}>
            {section !== NAV[i - 1]?.section && (
              <div className={cn('px-2 pb-2 text-[11px] font-medium uppercase tracking-wider text-slate-400', i === 0 ? 'pt-1' : 'pt-5')}>{section}</div>
            )}
            <button
              onClick={() => onChange(key)}
              className={cn(
                'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors',
                active === key ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
              )}
            >
              <Icon className={cn('h-4 w-4', active === key ? 'text-indigo-600' : 'text-slate-400')} />
              {label}
            </button>
          </div>
        ))}
      </nav>

      <div className="m-3 rounded-lg border border-slate-200/80 bg-slate-50 p-3">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
          <Database className="h-3.5 w-3.5 text-slate-400" /> Data coverage
        </div>
        <div className="mt-1 text-[11px] leading-4 text-slate-500">
          EIA weekly retail & spot, daily WTI/Brent
          <br />
          <span className="tabular-nums">Jan 4, 2021 – Dec 7, 2026</span>
        </div>
      </div>
    </aside>
  )
}
