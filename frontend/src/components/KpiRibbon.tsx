import { Area, AreaChart, ResponsiveContainer, YAxis } from 'recharts'
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import { Card } from './ui/card'
import { Badge } from './ui/badge'
import type { KpiResponse, WeekRow } from '../types/fuel'

interface CardSpec {
  key: keyof WeekRow
  label: string
  unit: string
  decimals: number
  footer: (k: KpiResponse) => string
}

const signed = (n: number, d = 3) => `${n >= 0 ? '+' : '−'}$${Math.abs(n).toFixed(d)}`

const CARDS: CardSpec[] = [
  {
    key: 'regular_gas', label: 'Regular gasoline', unit: '/gal', decimals: 3,
    footer: (k) => (k.region_code === 'NUS' ? 'National benchmark' : `${signed(k.vs_us.regular_gas)} vs U.S. average`),
  },
  {
    key: 'diesel_ulsd', label: 'Diesel (ULSD)', unit: '/gal', decimals: 3,
    footer: (k) => (k.region_code === 'NUS' ? 'National benchmark' : `${signed(k.vs_us.diesel_ulsd)} vs U.S. average`),
  },
  { key: 'wti_crude_bbl', label: 'WTI crude', unit: '/bbl', decimals: 2, footer: (k) => `$${k.latest.wti_crude_gal.toFixed(3)}/gal equivalent` },
  { key: 'retail_crude_spread', label: 'Retail − crude spread', unit: '/gal', decimals: 3, footer: () => 'Refining, distribution and taxes' },
]

function KpiCard({ spec, kpis }: { spec: CardSpec; kpis: KpiResponse }) {
  const value = kpis.latest[spec.key] as number
  const delta = value - (kpis.previous[spec.key] as number)
  const flat = Math.abs(delta) < 0.0005
  const Icon = flat ? Minus : delta > 0 ? ArrowUpRight : ArrowDownRight

  return (
    <Card className="overflow-hidden">
      <div className="p-5 pb-0">
        <div className="flex items-center justify-between">
          <span className="text-sm text-slate-500">{spec.label}</span>
          <Badge tone={flat ? 'neutral' : delta > 0 ? 'up' : 'down'}>
            <Icon className="h-3 w-3" />
            {Math.abs(delta).toFixed(spec.decimals)}
          </Badge>
        </div>
        <div className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
          ${value.toFixed(spec.decimals)}
          <span className="ml-1 text-sm font-normal text-slate-400">{spec.unit}</span>
        </div>
        <div className="mt-1 text-xs text-slate-500">{spec.footer(kpis)}</div>
      </div>
      <div className="mt-3 h-10">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={kpis.history} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
            <YAxis hide domain={['dataMin', 'dataMax']} />
            <Area type="monotone" dataKey={spec.key} stroke="#94a3b8" strokeWidth={1.25} fill="#f1f5f9" isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </Card>
  )
}

export default function KpiRibbon({ kpis }: { kpis: KpiResponse | null }) {
  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
      {CARDS.map((spec) =>
        kpis ? <KpiCard key={spec.key} spec={spec} kpis={kpis} /> : <Card key={spec.key} className="h-[148px] animate-pulse bg-slate-100/60" />,
      )}
    </div>
  )
}
