import { useMemo, useState } from 'react'
import {
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipProps,
} from 'recharts'
import { ServerCrash } from 'lucide-react'
import { api } from '../api/client'
import { useAsync } from '../hooks/useAsync'
import { useApp, usePageExport, type DateRange } from '../context/AppContext'
import KpiRibbon from '../components/KpiRibbon'
import PageHeader from '../components/layout/PageHeader'
import PaddMap from '../components/PaddMap'
import RegionSelector from '../components/RegionSelector'
import Segmented from '../components/Segmented'
import { Card, CardContent, CardHeader } from '../components/ui/card'
import { Badge } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import { cn } from '../lib/utils'
import type { Grade, RegionCode, SeriesRow } from '../types/fuel'
import { GRADE_LABEL, REGION_META } from '../types/fuel'

const EVENTS: (DateRange & { grade?: Grade; note: string })[] = [
  { key: 'ev-shock', label: '2022 supply shock', start: '2022-01-03', end: '2022-09-26', note: 'Russia–Ukraine: crude and retail spike together, then retail lags on the way down.' },
  { key: 'ev-summer', label: 'Summer-blend switch', start: '2026-02-02', end: '2026-07-27', note: 'Spring run-up as refineries switch to costlier low-RVP summer gasoline.' },
  { key: 'ev-distillate', label: 'Winter distillate spike', start: '2022-09-05', end: '2023-03-27', grade: 'diesel', note: 'Diesel decouples from crude as Northeast heating-oil demand tightens distillate supply.' },
]

const fmtMonth = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', year: '2-digit' })
const fmtDay = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
const ALL_REGIONS: RegionCode[] = ['NUS', 'R1X', 'R30', 'R50']

function ChartTooltip({ active, payload, label, lag }: TooltipProps<number, string> & { lag: number }) {
  if (!active || !payload?.length) return null
  const row = payload[0].payload as SeriesRow
  const regions = payload.filter((p) => p.dataKey && String(p.dataKey) in REGION_META)
  return (
    <div className="min-w-[210px] rounded-lg border border-slate-200/80 bg-white p-3 text-xs shadow-lg shadow-slate-900/5">
      <div className="mb-2 font-medium text-slate-900">Week of {fmtDay(String(label))}</div>
      {[...regions].sort((a, b) => (b.value ?? 0) - (a.value ?? 0)).map((p) => (
        <div key={String(p.dataKey)} className="flex items-center justify-between gap-4 py-0.5">
          <span className="flex items-center gap-1.5 text-slate-600">
            <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
            {REGION_META[p.dataKey as RegionCode].short}
          </span>
          <span className="font-medium text-slate-900">${p.value?.toFixed(3)}</span>
        </div>
      ))}
      <div className="mt-2 space-y-0.5 border-t border-slate-100 pt-2 text-slate-500">
        <div className="flex justify-between"><span>WTI{lag ? ` (${lag}w earlier)` : ''}</span><span className="text-slate-900">{row.wti_gal_lagged != null ? `$${row.wti_gal_lagged.toFixed(3)}/gal` : '—'}</span></div>
        <div className="flex justify-between"><span>WTI this week</span><span>${row.wti_bbl.toFixed(2)}/bbl</span></div>
      </div>
    </div>
  )
}

function Stat({ label, value, hint, emphasis }: { label: string; value: string; hint: string; emphasis?: boolean }) {
  return (
    <div>
      <div className="eyebrow">{label}</div>
      <div className={cn('mt-1 text-2xl font-semibold tracking-tight', emphasis ? 'text-indigo-600' : 'text-slate-900')}>{value}</div>
      <p className="mt-1 text-xs leading-5 text-slate-500">{hint}</p>
    </div>
  )
}

export default function ExplorerDashboard() {
  const { range, setRange } = useApp()
  const [focus, setFocus] = useState<RegionCode>('R1X')
  const [grade, setGrade] = useState<Grade>('regular')
  const [regions, setRegions] = useState<RegionCode[]>(ALL_REGIONS)
  const [lag, setLag] = useState(2)

  const selectFocus = (r: RegionCode) => {
    setFocus(r)
    setRegions((cur) => (cur.includes(r) ? cur : ALL_REGIONS.filter((x) => x === r || cur.includes(x))))
  }

  const kpis = useAsync(() => api.kpis(focus), [focus])
  const snapshot = useAsync(() => api.regions(grade), [grade])
  const series = useAsync(
    () => api.timeseries({ regions, grade, start_date: range.start, end_date: range.end, crude_lag_weeks: lag, focus_region: focus }),
    [regions.join(','), grade, range.start, range.end, lag, focus],
  )

  const stats = series.data?.stats
  const rows = series.data?.rows ?? []
  const ticks = useMemo(() => {
    const step = Math.max(1, Math.round(rows.length / 8))
    return rows.filter((_, i) => i % step === 0).map((r) => r.week_date)
  }, [rows])

  usePageExport({
    filename: `fuelpulse_${grade}_${range.start}_${range.end}.csv`,
    rows: () => rows.map(({ week_date, wti_bbl, wti_gal, wti_gal_lagged, ...prices }) => ({ week_date, ...prices, wti_bbl, wti_gal, [`wti_gal_lag_${lag}w`]: wti_gal_lagged })),
  })

  if (kpis.error || snapshot.error || series.error) {
    return (
      <Card className="mx-auto max-w-lg">
        <CardContent className="py-12 text-center">
          <ServerCrash className="mx-auto mb-3 h-8 w-8 text-slate-400" />
          <p className="font-semibold text-slate-900">Can't reach the FuelPulse API</p>
          <p className="mt-1 text-sm text-slate-500">Start the backend, then refresh.</p>
          <pre className="mt-4 rounded-lg bg-slate-50 p-3 text-left font-mono text-xs text-slate-700">cd backend && .venv/bin/uvicorn main:app --port 8000</pre>
        </CardContent>
      </Card>
    )
  }

  const pt = stats?.pass_through
  const horizon = Math.max(lag, 1)
  const activeEvent = EVENTS.find((e) => e.key === range.key)
  const snap = snapshot.data ?? []
  const maxPrice = Math.max(1, ...snap.map((s) => s.price))

  // Headline: where the focus region sits against the U.S. this week (EIA has no premium spread).
  const gradeWord = grade === 'diesel' ? 'diesel' : grade
  const k = kpis.data
  const spread = k && grade !== 'premium' ? k.vs_us[grade === 'diesel' ? 'diesel_ulsd' : 'regular_gas'] : null
  const price = k ? k.latest[grade === 'diesel' ? 'diesel_ulsd' : grade === 'premium' ? 'premium_gas' : 'regular_gas'] : null
  const title = !k || price == null
    ? 'Regional retail prices vs. crude'
    : focus === 'NUS' || spread == null || Math.abs(spread) < 0.005
      ? `${REGION_META[focus].short} ${gradeWord} averages $${price.toFixed(3)} this week`
      : `${REGION_META[focus].short} ${gradeWord} is running ${Math.abs(spread * 100).toFixed(0)}¢ ${spread > 0 ? 'above' : 'below'} the U.S. average`

  return (
    <div className="space-y-6">
      <PageHeader view="explorer" title={title}
        description="Weekly retail prices for each PADD region against WTI crude. Lag crude by a few weeks to test how quickly pump prices follow it up, and back down." />

      {/* Page controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <span>Focus region</span>
          <Badge tone="primary" className="text-xs">{REGION_META[focus].name}</Badge>
          {kpis.data && <span className="hidden md:inline">· EIA survey week of {fmtDay(kpis.data.week_date)}</span>}
        </div>
        <Segmented value={grade} onChange={setGrade} options={(Object.keys(GRADE_LABEL) as Grade[]).map((g) => ({ value: g, label: GRADE_LABEL[g] }))} />
      </div>

      <KpiRibbon kpis={kpis.data} />

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title={`${GRADE_LABEL[grade]} by PADD region`} description="Latest week · click a region to focus the dashboard" />
          <CardContent>
            <PaddMap snapshot={snapshot.data} grade={grade} focus={focus} onSelect={selectFocus} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader title="Regional ranking" description={`${GRADE_LABEL[grade]}, latest week`} />
          <CardContent className="pt-3">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                  <th className="pb-2 font-medium">Region</th>
                  <th className="pb-2 text-right font-medium">Price</th>
                  <th className="pb-2 text-right font-medium">WoW</th>
                  <th className="pb-2 text-right font-medium">YoY</th>
                </tr>
              </thead>
              <tbody>
                {snap.map((s) => (
                  <tr key={s.region_code} onClick={() => selectFocus(s.region_code)}
                    className={cn('cursor-pointer border-b border-slate-100 last:border-0 hover:bg-slate-50', s.region_code === focus && 'bg-indigo-50/50')}>
                    <td className="py-3">
                      <div className="flex items-center gap-2 font-medium text-slate-900">
                        <span className="h-2 w-2 rounded-full" style={{ background: REGION_META[s.region_code].color }} />
                        {REGION_META[s.region_code].short}
                      </div>
                      <div className="mt-1.5 h-1 w-full rounded-full bg-slate-100">
                        <div className="h-full rounded-full transition-all" style={{ width: `${(s.price / maxPrice) * 100}%`, background: REGION_META[s.region_code].color }} />
                      </div>
                    </td>
                    <td className="py-3 text-right font-semibold text-slate-900">${s.price.toFixed(3)}</td>
                    <td className={cn('py-3 text-right', s.wow > 0 ? 'text-rose-600' : 'text-emerald-600')}>{s.wow > 0 ? '+' : '−'}{Math.abs(s.wow * 100).toFixed(1)}¢</td>
                    <td className="py-3 text-right text-slate-500">{s.yoy == null ? '—' : `${s.yoy > 0 ? '+' : '−'}${Math.abs(s.yoy * 100).toFixed(0)}¢`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader
          title={`Retail ${GRADE_LABEL[grade].toLowerCase()} vs. WTI crude`}
          description={`${fmtDay(range.start)} – ${fmtDay(range.end)} · retail on the left axis, crude $/gal on the right`}
          actions={<RegionSelector selected={regions} locked={focus} onChange={setRegions} />}
        />
        <CardContent>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-500">Market events:</span>
            {EVENTS.map((e) => (
              <button key={e.key} onClick={() => { setRange(e); if (e.grade) setGrade(e.grade) }} className={cn('chip', range.key === e.key ? 'chip-on' : 'chip-off')}>
                {e.label}
              </button>
            ))}
            {activeEvent && <p className="w-full text-xs text-slate-500">{activeEvent.note}</p>}
          </div>
          <div className={cn('h-[360px] transition-opacity', series.loading && rows.length && 'opacity-60')}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={rows} margin={{ top: 8, right: 4, bottom: 0, left: -8 }}>
                <CartesianGrid stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="week_date" ticks={ticks} tickFormatter={fmtMonth} stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={{ stroke: '#e2e8f0' }} />
                <YAxis yAxisId="retail" domain={['auto', 'auto']} tickFormatter={(v) => `$${v.toFixed(2)}`} stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis yAxisId="crude" orientation="right" domain={['auto', 'auto']} tickFormatter={(v) => `$${v.toFixed(2)}`} stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip content={<ChartTooltip lag={lag} />} cursor={{ stroke: '#cbd5e1', strokeDasharray: '3 3' }} />
                {lag > 0 && <Line yAxisId="crude" dataKey="wti_gal" stroke="#cbd5e1" strokeDasharray="3 3" dot={false} isAnimationActive={false} />}
                <Line yAxisId="crude" dataKey="wti_gal_lagged" stroke="#0f172a" strokeWidth={1.25} strokeDasharray="6 3" dot={false} isAnimationActive={false} connectNulls />
                {regions.map((r) => (
                  <Line key={r} yAxisId="retail" dataKey={r} stroke={REGION_META[r].color} dot={false}
                    strokeWidth={r === focus ? 2.5 : 1.5} strokeOpacity={r === focus ? 1 : 0.6} isAnimationActive={false} activeDot={{ r: 3.5, strokeWidth: 0 }} />
                ))}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 flex flex-wrap gap-5 text-xs text-slate-500">
            {regions.map((r) => (
              <span key={r} className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded" style={{ background: REGION_META[r].color }} />{REGION_META[r].short}</span>
            ))}
            <span className="flex items-center gap-1.5"><span className="w-4 border-t border-dashed border-slate-900" />WTI $/gal{lag ? `, shifted ${lag}w` : ''}</span>
            {lag > 0 && <span className="flex items-center gap-1.5"><span className="w-4 border-t border-dashed border-slate-300" />WTI unshifted</span>}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader
          title="Rockets & feathers"
          description={`Do ${REGION_META[focus].short} pump prices rise faster than they fall? Shift crude forward and compare.`}
          actions={stats && <Button size="sm" variant="secondary" onClick={() => setLag(stats.best_lag_weeks)}>Best fit: {stats.best_lag_weeks}w lag</Button>}
        />
        <CardContent>
          <div className="grid gap-8 md:grid-cols-2 xl:grid-cols-4">
            <div>
              <div className="flex items-baseline justify-between">
                <span className="eyebrow">Crude lag</span>
                <span className="text-2xl font-semibold text-slate-900">{lag}<span className="text-sm font-normal text-slate-400"> wk</span></span>
              </div>
              <input className="mt-3" type="range" min={0} max={6} step={1} value={lag} onChange={(e) => setLag(Number(e.target.value))} />
              <div className="mt-1.5 flex justify-between text-[10px] text-slate-400">{Array.from({ length: 7 }, (_, i) => <span key={i}>{i}</span>)}</div>
            </div>
            <Stat label="r · weekly changes" value={stats?.changes_r?.toFixed(2) ?? '—'} emphasis hint="Share of crude's weekly move that shows up at the pump at this lag." />
            <Stat label="r · price levels" value={stats?.levels_r?.toFixed(2) ?? '—'} hint="Barely moves with lag: both series trend, so levels always look correlated." />
            <div>
              <div className="eyebrow">Pump response within {horizon}w, per 10¢ crude</div>
              <div className="mt-3 space-y-2.5">
                {[
                  { label: 'Crude up', ratio: pt?.up_ratio, n: pt?.up_weeks, cls: 'bg-rose-500' },
                  { label: 'Crude down', ratio: pt?.down_ratio, n: pt?.down_weeks, cls: 'bg-emerald-500' },
                ].map(({ label, ratio, n, cls }) => (
                  <div key={label} className="flex items-center gap-3 text-xs">
                    <span className="w-20 text-slate-600">{label}</span>
                    <div className="h-1.5 flex-1 rounded-full bg-slate-100">
                      <div className={cn('h-full rounded-full transition-all', cls)} style={{ width: `${Math.min(100, Math.max(0, (ratio ?? 0) * 70))}%` }} />
                    </div>
                    <span className="w-12 text-right font-medium text-slate-900">{ratio != null ? `${(ratio * 10).toFixed(1)}¢` : '—'}</span>
                    <span className="w-10 text-right text-[11px] text-slate-400">n={n ?? 0}</span>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-xs text-slate-500">Medians over the selected range. Up &gt; down = rockets & feathers.</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
