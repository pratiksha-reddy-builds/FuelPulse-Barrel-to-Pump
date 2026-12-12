import { useEffect, useMemo, useState } from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipProps,
} from 'recharts'
import { AlertTriangle, Info, Pause, Play } from 'lucide-react'
import { api } from '../api/client'
import { useAsync } from '../hooks/useAsync'
import { useApp, usePageExport } from '../context/AppContext'
import Segmented from '../components/Segmented'
import PageHeader from '../components/layout/PageHeader'
import { Card, CardContent, CardHeader } from '../components/ui/card'
import { Button } from '../components/ui/button'
import { cn } from '../lib/utils'
import type { AnatomyRow, CrudeBenchmark, FuelType, RegionCode } from '../types/fuel'
import { REGION_META } from '../types/fuel'

type BucketKey = 'crude' | 'refining' | 'distribution' | 'taxes'

const BUCKETS: { key: BucketKey; label: string; color: string; explain: string }[] = [
  { key: 'crude', label: 'Crude oil', color: '#312e81', explain: 'Crude benchmark ÷ 42' },
  { key: 'refining', label: 'Refining', color: '#4f46e5', explain: 'Wholesale spot − crude' },
  { key: 'distribution', label: 'Distribution & marketing', color: '#a5b4fc', explain: 'Retail − taxes − spot: freight, terminals, station margin' },
  { key: 'taxes', label: 'Taxes', color: '#cbd5e1', explain: 'Federal excise + state per-gallon taxes' },
]

const fmtMonth = (m: string, style: 'short' | 'long' = 'long') =>
  new Date(m + 'T00:00:00').toLocaleDateString('en-US', { month: style, year: style === 'long' ? 'numeric' : '2-digit' })
const usd = (n: number, d = 2) => `${n < 0 ? '−' : ''}$${Math.abs(n).toFixed(d)}`

const bucketsFor = (row: AnatomyRow, stripTaxes: boolean) =>
  BUCKETS.filter((b) => !(stripTaxes && b.key === 'taxes')).map((b) => ({ ...b, value: row[b.key] }))
const totalOf = (row: AnatomyRow, stripTaxes: boolean) => bucketsFor(row, stripTaxes).reduce((s, p) => s + p.value, 0)

function RegionBar({ row, stripTaxes, mode, scaleMax, active, onClick }: {
  row: AnatomyRow; stripTaxes: boolean; mode: 'usd' | 'pct'; scaleMax: number; active: boolean; onClick: () => void
}) {
  const parts = bucketsFor(row, stripTaxes)
  const total = parts.reduce((s, p) => s + p.value, 0)
  // A negative bucket (retail margin squeezed below zero) can't be drawn as a segment, so it's flagged instead.
  const positive = parts.filter((p) => p.value > 0)
  const positiveSum = positive.reduce((s, p) => s + p.value, 0)
  const negative = parts.filter((p) => p.value < 0)

  return (
    <button onClick={onClick} className={cn('w-full rounded-lg px-3 py-3 text-left transition-colors', active ? 'bg-indigo-50/60 ring-1 ring-indigo-200' : 'hover:bg-slate-50')}>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-slate-900">{REGION_META[row.region_code].short}</span>
          <span className="text-xs text-slate-400">wholesale: {row.spot_hub}</span>
        </div>
        <div className="text-base font-semibold text-slate-900">
          {usd(total, 3)}<span className="ml-1 text-xs font-normal text-slate-400">{stripTaxes ? 'pre-tax' : '/gal'}</span>
        </div>
      </div>
      <div className="h-7 w-full rounded-md bg-slate-100">
        <div className="flex h-full overflow-hidden rounded-md transition-all duration-300"
          style={{ width: `${mode === 'pct' ? 100 : (positiveSum / scaleMax) * 100}%` }}>
          {positive.map((p) => (
            <div key={p.key} className="flex h-full items-center justify-center border-r border-white/60 transition-all duration-300 last:border-0"
              style={{ width: `${(p.value / positiveSum) * 100}%`, background: p.color }} title={`${p.label}: ${usd(p.value, 3)}`}>
              <span className={cn('truncate px-1 text-[11px] font-medium', p.key === 'taxes' || p.key === 'distribution' ? 'text-slate-800' : 'text-white')}>
                {p.value / positiveSum > 0.09 && (mode === 'pct' ? `${Math.round((p.value / total) * 100)}%` : usd(p.value))}
              </span>
            </div>
          ))}
        </div>
      </div>
      {negative.map((n) => (
        <div key={n.key} className="mt-2 flex items-center gap-1.5 text-xs text-amber-700">
          <AlertTriangle className="h-3.5 w-3.5" />
          {n.label} squeezed to {usd(n.value, 3)}/gal: retailers absorbing a wholesale spike
        </div>
      ))}
    </button>
  )
}

function TrendTooltip({ active, payload, label }: TooltipProps<number, string>) {
  if (!active || !payload?.length) return null
  const total = payload.reduce((s, p) => s + (p.value ?? 0), 0)
  return (
    <div className="rounded-lg border border-slate-200/80 bg-white p-3 text-xs shadow-lg shadow-slate-900/5">
      <div className="mb-1.5 font-medium text-slate-900">{fmtMonth(String(label))}</div>
      {[...payload].reverse().map((p) => (
        <div key={String(p.dataKey)} className="flex justify-between gap-6 py-0.5">
          <span className="flex items-center gap-1.5 text-slate-600">
            <span className="h-2 w-2 rounded-sm" style={{ background: p.color }} />
            {BUCKETS.find((b) => b.key === p.dataKey)?.label}
          </span>
          <span className="text-slate-900">{usd(p.value ?? 0, 3)}</span>
        </div>
      ))}
      <div className="mt-1.5 flex justify-between border-t border-slate-100 pt-1.5 font-medium text-slate-900">
        <span>Total</span><span>{usd(total, 3)}</span>
      </div>
    </div>
  )
}

export default function PumpAnatomyPage() {
  const { range } = useApp()
  const [fuel, setFuel] = useState<FuelType>('gas')
  const [crude, setCrude] = useState<CrudeBenchmark>('wti')
  const [mode, setMode] = useState<'usd' | 'pct'>('usd')
  const [stripTaxes, setStripTaxes] = useState(false)
  const [focus, setFocus] = useState<RegionCode>('R1X')
  const [monthIdx, setMonthIdx] = useState<number | null>(null)
  const [playing, setPlaying] = useState(false)

  const anatomy = useAsync(() => api.anatomy(fuel, crude), [fuel, crude])
  // The global date filter bounds which months the time slider and trend chart cover.
  const rows = useMemo(
    () => (anatomy.data ?? []).filter((r) => r.month >= range.start.slice(0, 7) + '-01' && r.month <= range.end),
    [anatomy.data, range.start, range.end],
  )
  const months = useMemo(() => [...new Set(rows.map((r) => r.month))], [rows])
  useEffect(() => setMonthIdx(null), [range.start, range.end])
  const idx = Math.min(monthIdx ?? months.length - 1, months.length - 1)
  const month = months[idx]

  useEffect(() => {
    if (!playing) return
    const t = setInterval(() => {
      setMonthIdx((i) => {
        const next = (i ?? months.length - 1) + 1
        if (next >= months.length) {
          setPlaying(false)
          return months.length - 1
        }
        return next
      })
    }, 300)
    return () => clearInterval(t)
  }, [playing, months.length])

  const monthRows = rows.filter((r) => r.month === month)
  const sorted = [...monthRows].sort((a, b) => totalOf(b, stripTaxes) - totalOf(a, stripTaxes))
  // Fixed $ scale across the range so bars visibly grow and shrink while playing.
  const scaleMax = useMemo(
    () => Math.max(1, ...rows.map((r) => bucketsFor(r, stripTaxes).reduce((s, p) => s + Math.max(0, p.value), 0))),
    [rows, stripTaxes],
  )

  const focusRow = monthRows.find((r) => r.region_code === focus)
  const baseline: RegionCode = focus === 'R30' ? 'NUS' : 'R30'
  const baseRow = monthRows.find((r) => r.region_code === baseline)
  const gap = focusRow && baseRow ? bucketsFor(focusRow, stripTaxes).map((b) => ({ ...b, diff: focusRow[b.key] - baseRow[b.key] })) : []
  const gapTotal = gap.reduce((s, g) => s + g.diff, 0)
  const gapMax = Math.max(0.01, ...gap.map((g) => Math.abs(g.diff)))
  const topDriver = [...gap].sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))[0]
  const grossGap = gap.reduce((s, g) => s + Math.abs(g.diff), 0)

  const trend = rows.filter((r) => r.region_code === focus).map((r) => ({
    month: r.month, crude: r.crude, refining: r.refining, distribution: r.distribution, ...(stripTaxes ? {} : { taxes: r.taxes }),
  }))
  const peakIdx = months.indexOf('2022-06-01')

  usePageExport({
    filename: `fuelpulse_anatomy_${fuel}_${crude}_${range.start}_${range.end}.csv`,
    rows: () => rows.map((r) => ({ ...r })),
  })

  const crudeShare = focusRow && focusRow.retail > 0 ? Math.round((focusRow.crude / focusRow.retail) * 100) : null
  const title = crudeShare == null
    ? 'Where every dollar of a gallon goes'
    : `Crude is ${crudeShare}% of a ${REGION_META[focus].short} gallon of ${fuel === 'gas' ? 'gasoline' : 'diesel'}`

  return (
    <div className="space-y-6">
      <PageHeader view="anatomy" title={title}
        description={<>Each gallon split into crude, refining, distribution and taxes, by region and month{month ? <>. Showing <span className="font-medium text-slate-900">{fmtMonth(month)}</span></> : null}. Press play to watch the mix shift over time.</>} />

      <div className="flex flex-wrap items-center gap-3">
        <Segmented value={fuel} onChange={setFuel} options={[{ value: 'gas', label: 'Gasoline' }, { value: 'diesel', label: 'Diesel' }]} />
        <Segmented value={crude} onChange={setCrude} options={[{ value: 'wti', label: 'WTI' }, { value: 'brent', label: 'Brent' }]} />
        <Segmented value={mode} onChange={setMode} options={[{ value: 'usd', label: '$/gal' }, { value: 'pct', label: '% share' }]} />
        <label className="ml-auto flex cursor-pointer items-center gap-2.5 text-sm text-slate-600">
          <button role="switch" aria-checked={stripTaxes} onClick={() => setStripTaxes((s) => !s)}
            className={cn('relative h-5 w-9 rounded-full transition-colors', stripTaxes ? 'bg-indigo-600' : 'bg-slate-200')}>
            <span className={cn('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all', stripTaxes ? 'left-[18px]' : 'left-0.5')} />
          </button>
          Strip out taxes
        </label>
      </div>

      {/* Time slider */}
      <Card>
        <CardContent className="flex flex-wrap items-center gap-6">
          <Button variant="primary" className="h-9 w-9 rounded-full p-0" aria-label={playing ? 'Pause' : 'Play'}
            onClick={() => { if (idx >= months.length - 1) setMonthIdx(0); setPlaying((p) => !p) }}>
            {playing ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}
          </Button>
          <div className="w-36">
            <div className="eyebrow">Month</div>
            <div className="text-lg font-semibold text-slate-900">{month ? fmtMonth(month) : '—'}</div>
          </div>
          <div className="min-w-[240px] flex-1">
            <input type="range" min={0} max={Math.max(0, months.length - 1)} value={Math.max(0, idx)}
              onChange={(e) => { setPlaying(false); setMonthIdx(Number(e.target.value)) }} />
            <div className="mt-1.5 flex justify-between text-[10px] text-slate-400">
              {months.filter((m, i) => i === 0 || m.endsWith('-01-01')).map((m) => <span key={m}>{fmtMonth(m, 'short')}</span>)}
            </div>
          </div>
          <div className="flex gap-2">
            {peakIdx >= 0 && <button onClick={() => { setPlaying(false); setMonthIdx(peakIdx) }} className={cn('chip', idx === peakIdx ? 'chip-on' : 'chip-off')}>Jun 2022 peak</button>}
            <button onClick={() => { setPlaying(false); setMonthIdx(null) }} className={cn('chip', idx === months.length - 1 ? 'chip-on' : 'chip-off')}>Latest</button>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            title={`${fuel === 'gas' ? 'Regular gasoline' : 'Diesel'} price stack · ${month ? fmtMonth(month) : ''}`}
            description="Monthly average per region. Click a region to analyse it."
            actions={
              <div className="flex flex-wrap gap-3">
                {BUCKETS.filter((b) => !(stripTaxes && b.key === 'taxes')).map((b) => (
                  <span key={b.key} className="flex items-center gap-1.5 text-xs text-slate-500" title={b.explain}>
                    <span className="h-2.5 w-2.5 rounded-sm" style={{ background: b.color }} /> {b.label}
                  </span>
                ))}
              </div>
            }
          />
          <CardContent className="space-y-1 pt-3">
            {anatomy.loading && !rows.length
              ? [0, 1, 2, 3].map((i) => <div key={i} className="h-[68px] animate-pulse rounded-lg bg-slate-100" />)
              : sorted.map((r) => (
                  <RegionBar key={r.region_code} row={r} stripTaxes={stripTaxes} mode={mode} scaleMax={scaleMax}
                    active={r.region_code === focus} onClick={() => setFocus(r.region_code)} />
                ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader title="Price gap breakdown" description={`${REGION_META[focus].short} vs ${REGION_META[baseline].short}, by bucket`} />
          <CardContent>
            <div className="text-3xl font-semibold tracking-tight text-slate-900">
              {gapTotal >= 0 ? '+' : '−'}${Math.abs(gapTotal).toFixed(3)}
              <span className="ml-1 text-sm font-normal text-slate-400">/gal</span>
            </div>
            <div className="mt-6 space-y-4">
              {gap.map((g) => (
                <div key={g.key}>
                  <div className="mb-1.5 flex justify-between text-sm">
                    <span className="text-slate-600">{g.label}</span>
                    <span className={cn('font-medium', g.diff > 0 ? 'text-rose-600' : 'text-emerald-600')}>
                      {g.diff >= 0 ? '+' : '−'}{Math.abs(g.diff * 100).toFixed(1)}¢
                    </span>
                  </div>
                  <div className="relative h-1.5 rounded-full bg-slate-100">
                    <span className="absolute left-1/2 top-[-3px] h-3 w-px bg-slate-300" />
                    <div className="absolute top-0 h-full rounded-full transition-all duration-300"
                      style={{
                        background: g.diff > 0 ? '#e11d48' : '#059669',
                        left: g.diff >= 0 ? '50%' : `${50 - (Math.abs(g.diff) / gapMax) * 50}%`,
                        width: `${(Math.abs(g.diff) / gapMax) * 50}%`,
                      }} />
                  </div>
                </div>
              ))}
            </div>
            {topDriver && (
              <p className="mt-6 rounded-lg border border-slate-200/80 bg-slate-50 p-3 text-xs leading-5 text-slate-600">
                Largest driver: <span className="font-medium text-slate-900">{topDriver.label.toLowerCase()}</span>,{' '}
                {Math.round((Math.abs(topDriver.diff) / Math.max(0.001, grossGap)) * 100)}% of the gross difference.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader title={`${REGION_META[focus].name} · monthly breakdown`} description="Click the chart to jump to a month" />
        <CardContent>
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend} margin={{ top: 8, right: 4, bottom: 0, left: -8 }}
                onClick={(e) => { if (e?.activeLabel) { setPlaying(false); setMonthIdx(months.indexOf(String(e.activeLabel))) } }}>
                <CartesianGrid stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="month" tickFormatter={(m) => fmtMonth(m, 'short')} stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={{ stroke: '#e2e8f0' }} minTickGap={40} />
                <YAxis tickFormatter={(v) => `$${v.toFixed(2)}`} stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip content={<TrendTooltip />} cursor={{ stroke: '#cbd5e1' }} />
                {BUCKETS.filter((b) => !(stripTaxes && b.key === 'taxes')).map((b) => (
                  <Area key={b.key} type="monotone" dataKey={b.key} stackId="1" stroke={b.color} strokeWidth={1} fill={b.color} fillOpacity={0.85} isAnimationActive={false} />
                ))}
                {month && <ReferenceLine x={month} stroke="#0f172a" strokeDasharray="4 3" />}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <div className="flex gap-2.5 rounded-xl border border-slate-200/80 bg-white p-4 text-xs leading-5 text-slate-500">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
        <span>
          Method: monthly averages of weekly EIA retail prices and EIA weekly spot prices at each region's supply hub
          (New York Harbor, U.S. Gulf Coast, Los Angeles; U.S. uses the 3-hub average). Crude from EIA daily {crude === 'wti' ? 'WTI' : 'Brent'} spot.
          Taxes are federal excise plus approximate 2025 state per-gallon taxes, population-weighted and held constant over time
          (percentage sales taxes excluded). See backend/data/reference/README.md.
        </span>
      </div>
    </div>
  )
}
