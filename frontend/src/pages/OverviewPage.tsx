import type { ReactNode } from 'react'
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowDownRight, ArrowRight, ArrowUpRight, GraduationCap, Layers, LineChart, Route } from 'lucide-react'
import { api } from '../api/client'
import { useAsync } from '../hooks/useAsync'
import { COVERAGE_END } from '../context/AppContext'
import PaddOverviewMap, { PADD_INFO } from '../components/home/PaddOverviewMap'
import Term from '../components/Term'
import { Card, CardContent, CardHeader } from '../components/ui/card'
import PageHeader from '../components/layout/PageHeader'
import type { ViewKey } from '../components/layout/Sidebar'
import type { PaddCode, PaddSnapshot } from '../types/fuel'

const fmtDay = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
const fmtMonth = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'short' })
const cents = (n: number) => `${n >= 0 ? '+' : '−'}${Math.abs(n * 100).toFixed(1)}¢`
const daysBefore = (d: string, days: number) => {
  const t = new Date(d + 'T00:00:00')
  t.setDate(t.getDate() - days)
  return t.toISOString().slice(0, 10)
}

const TOOLS: { key: ViewKey; title: string; body: string; icon: typeof LineChart }[] = [
  { key: 'explorer', title: 'Market Explorer', body: 'Regional prices against crude, with the rockets & feathers lag test', icon: LineChart },
  { key: 'anatomy', title: 'Pump Anatomy', body: 'Crude, refining, distribution and taxes, month by month', icon: Layers },
  { key: 'trip', title: 'Trip & Fleet Lab', body: 'Price a route at real regional prices and scale it to a fleet', icon: Route },
]

function Section({ title, description, action, children }: { title: string; description?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-slate-900">{title}</h2>
          {description && <p className="mt-1 max-w-prose text-sm leading-6 text-slate-500">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

function Delta({ value, unit = '¢' }: { value: number; unit?: '¢' | '$' }) {
  const up = value > 0
  const Icon = up ? ArrowUpRight : ArrowDownRight
  const text = unit === '¢' ? `${Math.abs(value * 100).toFixed(1)}¢` : `$${Math.abs(value).toFixed(2)}`
  return (
    <span className={up ? 'inline-flex items-center text-rose-600' : 'inline-flex items-center text-emerald-600'}>
      <Icon className="h-3.5 w-3.5" />
      {text}
    </span>
  )
}

function MiniStat({ label, value, delta }: { label: string; value: string; delta?: ReactNode }) {
  return (
    <div className="flex flex-col justify-center rounded-lg border border-slate-200/80 bg-white px-4 py-3">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="mt-1 flex items-baseline justify-between gap-2">
        <span className="text-xl font-semibold tracking-tight text-slate-900">{value}</span>
        {delta && <span className="text-xs font-medium">{delta}</span>}
      </div>
    </div>
  )
}

function headline(national: PaddSnapshot) {
  const w = national.regular_wow
  const verb = Math.abs(w) < 0.005 ? 'held steady' : w < 0 ? `fell ${Math.abs(w * 100).toFixed(1)}¢` : `rose ${(w * 100).toFixed(1)}¢`
  return `Pump prices ${verb} this week`
}

function Summary({ national, wti, wtiDelta }: { national: PaddSnapshot; wti: number; wtiDelta: number }) {
  return (
    <>
      U.S. regular averages <span className="font-medium text-slate-900">${national.regular_gas.toFixed(3)}</span>
      {national.regular_yoy != null && <>, {Math.abs(national.regular_yoy * 100).toFixed(1)}¢ {national.regular_yoy >= 0 ? 'above' : 'below'} a year ago</>}.
      Diesel {national.diesel_wow < 0 ? 'fell' : 'rose'} {Math.abs(national.diesel_wow * 100).toFixed(1)}¢ to{' '}
      <span className="font-medium text-slate-900">${national.diesel_ulsd.toFixed(3)}</span>, while WTI crude{' '}
      {wtiDelta < 0 ? 'slipped' : 'climbed'} ${Math.abs(wtiDelta).toFixed(2)} to{' '}
      <span className="font-medium text-slate-900">${wti.toFixed(2)}/bbl</span>.
    </>
  )
}

function YearChart() {
  const ts = useAsync(
    () => api.timeseries({ regions: ['NUS'], grade: 'regular', start_date: daysBefore(COVERAGE_END, 364), end_date: COVERAGE_END, crude_lag_weeks: 0, focus_region: 'NUS' }),
    [],
  )
  if (!ts.data) return <div className="h-full animate-pulse rounded-lg bg-slate-100/60" />
  return (
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart data={ts.data.rows} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
        <defs>
          <linearGradient id="nusFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4f46e5" stopOpacity={0.18} />
            <stop offset="100%" stopColor="#4f46e5" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="#f1f5f9" vertical={false} />
        <XAxis dataKey="week_date" tickFormatter={fmtMonth} tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} minTickGap={28} />
        <YAxis tickFormatter={(v: number) => `$${v.toFixed(2)}`} tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} domain={['auto', 'auto']} width={52} />
        <Tooltip
          contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12 }}
          labelFormatter={(d: string) => `Week of ${fmtDay(d)}`}
          formatter={(v: number, name: string) => [`$${v.toFixed(3)}/gal`, name]}
        />
        <Area type="monotone" dataKey="NUS" name="U.S. regular" stroke="#4f46e5" strokeWidth={2} fill="url(#nusFill)" isAnimationActive={false} />
        <Line type="monotone" dataKey="wti_gal" name="WTI crude" stroke="#94a3b8" strokeWidth={1.5} strokeDasharray="4 4" dot={false} isAnimationActive={false} />
      </ComposedChart>
    </ResponsiveContainer>
  )
}

function Movers({ regional }: { regional: PaddSnapshot[] }) {
  const rows = [...regional].sort((a, b) => a.regular_wow - b.regular_wow)
  const max = Math.max(0.01, ...rows.map((r) => Math.abs(r.regular_wow)))
  return (
    <div className="divide-y divide-slate-100">
      <div className="grid grid-cols-[1fr_68px_1fr_56px_56px] items-center gap-3 pb-2 text-xs text-slate-500 sm:grid-cols-[1fr_80px_1.6fr_64px_80px]">
        <span>Region</span>
        <span className="text-right">Regular</span>
        <span className="text-center">Week over week</span>
        <span className="text-right">Change</span>
        <span className="text-right">vs last year</span>
      </div>
      {rows.map((r) => {
        const code = r.region_code as PaddCode
        const width = `${(Math.abs(r.regular_wow) / max) * 50}%`
        const down = r.regular_wow < 0
        return (
          <div key={code} className="grid grid-cols-[1fr_68px_1fr_56px_56px] items-center gap-3 py-2.5 text-sm sm:grid-cols-[1fr_80px_1.6fr_64px_80px]">
            <div className="min-w-0">
              <div className="truncate text-slate-900">{PADD_INFO[code].short}</div>
              <div className="text-xs text-slate-400">{PADD_INFO[code].padd}</div>
            </div>
            <span className="text-right font-medium text-slate-900">${r.regular_gas.toFixed(3)}</span>
            <div className="relative h-6">
              <span className="absolute inset-y-0 left-1/2 w-px bg-slate-200" />
              <span
                className={down ? 'absolute top-1 h-4 rounded-l bg-emerald-500/80' : 'absolute top-1 h-4 rounded-r bg-rose-500/80'}
                style={down ? { right: '50%', width } : { left: '50%', width }}
              />
            </div>
            <span className={down ? 'text-right text-xs font-medium text-emerald-700' : 'text-right text-xs font-medium text-rose-700'}>{cents(r.regular_wow)}</span>
            <span className="text-right text-xs text-slate-500">{r.regular_yoy != null ? cents(r.regular_yoy) : '—'}</span>
          </div>
        )
      })}
    </div>
  )
}

export default function OverviewPage({ onNavigate }: { onNavigate: (v: ViewKey) => void }) {
  const padds = useAsync(() => api.padds(), [])
  const us = useAsync(() => api.kpis('NUS'), [])

  const rows = padds.data ?? []
  const national = rows.find((r) => r.region_code === 'NUS')
  const regional = rows.filter((r) => r.region_code !== 'NUS')
  const byPrice = [...regional].sort((a, b) => a.regular_gas - b.regular_gas)
  const cheapest = byPrice[0]
  const priciest = byPrice[byPrice.length - 1]
  const wti = us.data?.latest
  const wtiDelta = us.data ? us.data.latest.wti_crude_bbl - us.data.previous.wti_crude_bbl : 0

  if (padds.error) {
    return (
      <Card>
        <CardContent className="py-16 text-center text-sm text-slate-500">Can't reach the FuelPulse API. Start the backend and refresh.</CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-8">
      {/* This week's story in one sentence */}
      <PageHeader
        view="overview"
        title={national ? headline(national) : 'This week in U.S. fuel markets'}
        description={national && wti ? <Summary national={national} wti={wti.wti_crude_bbl} wtiDelta={wtiDelta} /> : 'Loading the latest EIA survey week…'}
        meta={
          <span className="flex items-center gap-2 font-medium text-indigo-700">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-indigo-400 opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-indigo-600" />
            </span>
            {national ? `EIA survey · week of ${fmtDay(national.week_date)}` : 'Loading latest week…'}
          </span>
        }
      />

      {/* The headline's numbers, backed by a year of data */}
      <Card className="overflow-hidden">
        <div className="grid lg:grid-cols-5">
          <div className="flex flex-col border-b border-slate-200/80 bg-gradient-to-b from-indigo-50/70 to-white p-6 lg:col-span-2 lg:border-b-0 lg:border-r lg:p-8">
            <div className="eyebrow">This week</div>
            {/* Tiles stretch to the chart's height so the two halves of the card line up */}
            {!(national && wti && cheapest && priciest) && (
              <div className="mt-3 grid flex-1 auto-rows-fr grid-cols-2 gap-3 lg:grid-cols-1">
                {[0, 1, 2, 3].map((i) => <div key={i} className="min-h-[74px] animate-pulse rounded-lg bg-slate-100" />)}
              </div>
            )}
            {national && wti && cheapest && priciest && (
              <div className="mt-3 grid flex-1 auto-rows-fr grid-cols-2 gap-3 lg:grid-cols-1">
                <MiniStat label="U.S. regular" value={`$${national.regular_gas.toFixed(3)}`} delta={<Delta value={national.regular_wow} />} />
                <MiniStat label="U.S. diesel" value={`$${national.diesel_ulsd.toFixed(3)}`} delta={<Delta value={national.diesel_wow} />} />
                <MiniStat label="WTI crude /bbl" value={`$${wti.wti_crude_bbl.toFixed(2)}`} delta={<Delta value={wtiDelta} unit="$" />} />
                <MiniStat label="Regional spread" value={`$${(priciest.regular_gas - cheapest.regular_gas).toFixed(2)}`}
                  delta={<span className="text-slate-400">{PADD_INFO[priciest.region_code as PaddCode].short.split(' ')[0]}–{PADD_INFO[cheapest.region_code as PaddCode].short.split(' ')[0]}</span>} />
              </div>
            )}
          </div>
          <div className="flex flex-col p-6 lg:col-span-3 lg:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-slate-900">The last 12 months</div>
                <div className="text-xs text-slate-500">U.S. regular retail vs. <Term k="wti">WTI</Term> crude, both in $/gal</div>
              </div>
              <div className="flex items-center gap-4 text-xs text-slate-500">
                <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded bg-indigo-600" />U.S. regular</span>
                <span className="flex items-center gap-1.5"><span className="w-4 border-t border-dashed border-slate-400" />WTI crude</span>
              </div>
            </div>
            <div className="mt-4 h-64 flex-1 lg:h-auto lg:min-h-[280px]">
              <YearChart />
            </div>
            <p className="mt-3 text-xs text-slate-500">
              The gap between the lines is everything that isn't crude: refining, distribution, retail margin and taxes.
            </p>
          </div>
        </div>
      </Card>

      <Section title="Prices across the country" description={<>EIA reports prices for seven <Term k="padd">PADD</Term> regions, each with its own supply chain. Hover or click a region to see why it costs what it does.</>}>
        <Card>
          <CardContent>
            <PaddOverviewMap padds={padds.data} />
          </CardContent>
        </Card>
      </Section>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="This week's movers" description="Change in regular gasoline by region, sorted from biggest drop to biggest rise" />
          <CardContent>{regional.length ? <Movers regional={regional} /> : <div className="h-72 animate-pulse rounded-lg bg-slate-100/60" />}</CardContent>
        </Card>

        <Card className="flex flex-col">
          <CardHeader title="Go deeper" description="Three tools built on the same weekly data" />
          <CardContent className="flex flex-1 flex-col gap-3">
            {TOOLS.map(({ key, title, body, icon: Icon }) => (
              <button key={key} onClick={() => onNavigate(key)}
                className="group flex flex-1 items-center gap-4 rounded-lg border border-slate-200/80 p-4 text-left transition-colors hover:border-indigo-200 hover:bg-indigo-50/40">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-slate-900">{title}</div>
                  <p className="mt-0.5 text-xs leading-5 text-slate-500">{body}</p>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-slate-300 transition-all group-hover:translate-x-0.5 group-hover:text-indigo-600" />
              </button>
            ))}
          </CardContent>
        </Card>
      </div>

      <button onClick={() => onNavigate('learn')}
        className="group flex w-full flex-wrap items-center gap-5 rounded-xl border border-indigo-100 bg-gradient-to-r from-indigo-50 to-white p-6 text-left transition-colors hover:border-indigo-200">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 text-white">
          <GraduationCap className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-slate-900">New to fuel pricing? Start here</div>
          <p className="mt-0.5 text-sm text-slate-600">
            A five-minute guide: the journey of a gallon, why regions differ, what moves prices, and how to read each tool.
          </p>
        </div>
        <span className="flex items-center gap-1 text-sm font-medium text-indigo-600">
          Open Fuel 101 <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </span>
      </button>

      <footer className="border-t border-slate-200/80 pt-6 text-xs leading-5 text-slate-500">
        <span className="font-medium text-slate-700">Sources:</span> EIA Gasoline & Diesel Fuel Update (weekly retail, all PADDs) · EIA spot
        prices (NY Harbor, Gulf Coast, Los Angeles) · EIA WTI and Brent spot (daily, averaged weekly) · approximate 2025 state fuel taxes,
        population-weighted and held constant. Frozen 2021–2026 snapshot.
      </footer>
    </div>
  )
}
