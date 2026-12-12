import { useMemo, useState } from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipProps,
} from 'recharts'
import { Car, CarFront, Package, Truck } from 'lucide-react'
import { api } from '../api/client'
import { useAsync } from '../hooks/useAsync'
import { useApp, usePageExport } from '../context/AppContext'
import RouteMap, { type LonLat } from '../components/RouteMap'
import Segmented from '../components/Segmented'
import PageHeader from '../components/layout/PageHeader'
import { Card, CardContent, CardHeader } from '../components/ui/card'
import { Badge } from '../components/ui/badge'
import { cn } from '../lib/utils'
import type { Grade, RegionCode, TripLeg, TripSnapshot } from '../types/fuel'
import { GRADE_LABEL, REGION_META } from '../types/fuel'

interface CorridorLeg extends TripLeg {
  points: LonLat[]
}
interface Corridor {
  key: string
  name: string
  blurb: string
  legs: CorridorLeg[]
  cities: { name: string; at: LonLat }[]
}

const C = {
  boston: [-71.06, 42.36], danbury: [-73.45, 41.39], scranton: [-75.66, 41.41], harrisburg: [-76.88, 40.27],
  roanoke: [-79.94, 37.27], knoxville: [-83.92, 35.96], nashville: [-86.78, 36.16], memphis: [-90.05, 35.15],
  littleRock: [-92.29, 34.75], texarkana: [-94.05, 33.43], dallas: [-96.8, 32.78], austin: [-97.74, 30.27],
  portlandMe: [-70.26, 43.66], burlington: [-73.21, 44.48], hartford: [-72.68, 41.76], providence: [-71.41, 41.82],
  seattle: [-122.33, 47.61], portlandOr: [-122.68, 45.52], sacramento: [-121.49, 38.58], losAngeles: [-118.24, 34.05],
  houston: [-95.37, 29.76], lakeCharles: [-93.22, 30.23], batonRouge: [-91.15, 30.45], newOrleans: [-90.07, 29.95], mobile: [-88.04, 30.69],
} satisfies Record<string, LonLat>

// Approximate interstate driving miles per leg.
const CORRIDORS: Corridor[] = [
  {
    key: 'bos-aus', name: 'Boston → Austin', blurb: 'Cross-country via I-84, I-81, I-40, I-30',
    legs: [
      { region_code: 'R1X', label: 'Boston, MA → Danbury, CT', miles: 150, points: [C.boston, C.hartford, C.danbury] },
      { region_code: 'NUS', label: 'Danbury, CT → Memphis, TN', miles: 1100, points: [C.danbury, C.scranton, C.harrisburg, C.roanoke, C.knoxville, C.nashville, C.memphis] },
      { region_code: 'R30', label: 'West Memphis, AR → Austin, TX', miles: 655, points: [C.memphis, C.littleRock, C.texarkana, C.dallas, C.austin] },
    ],
    cities: [
      { name: 'Boston', at: C.boston }, { name: 'Harrisburg', at: C.harrisburg }, { name: 'Knoxville', at: C.knoxville },
      { name: 'Memphis', at: C.memphis }, { name: 'Dallas', at: C.dallas }, { name: 'Austin', at: C.austin },
    ],
  },
  {
    key: 'ne-loop', name: 'New England Loop', blurb: 'Regional delivery circuit, all PADD 1A',
    legs: [
      { region_code: 'R1X', label: 'Boston → Portland, ME', miles: 110, points: [C.boston, C.portlandMe] },
      { region_code: 'R1X', label: 'Portland, ME → Burlington, VT', miles: 235, points: [C.portlandMe, C.burlington] },
      { region_code: 'R1X', label: 'Burlington, VT → Hartford, CT', miles: 235, points: [C.burlington, C.hartford] },
      { region_code: 'R1X', label: 'Hartford → Providence → Boston', miles: 125, points: [C.hartford, C.providence, C.boston] },
    ],
    cities: [
      { name: 'Boston', at: C.boston }, { name: 'Portland', at: C.portlandMe }, { name: 'Burlington', at: C.burlington },
      { name: 'Hartford', at: C.hartford }, { name: 'Providence', at: C.providence }, { name: 'Boston', at: C.boston },
    ],
  },
  {
    key: 'wc-freight', name: 'West Coast Freight', blurb: 'I-5 corridor, Seattle to Los Angeles',
    legs: [
      { region_code: 'R50', label: 'Seattle, WA → Portland, OR', miles: 174, points: [C.seattle, C.portlandOr] },
      { region_code: 'R50', label: 'Portland, OR → Sacramento, CA', miles: 580, points: [C.portlandOr, C.sacramento] },
      { region_code: 'R50', label: 'Sacramento → Los Angeles, CA', miles: 385, points: [C.sacramento, C.losAngeles] },
    ],
    cities: [{ name: 'Seattle', at: C.seattle }, { name: 'Portland', at: C.portlandOr }, { name: 'Sacramento', at: C.sacramento }, { name: 'Los Angeles', at: C.losAngeles }],
  },
  {
    key: 'gulf-run', name: 'Gulf Coast Run', blurb: 'I-10 refinery row, Houston to Mobile',
    legs: [
      { region_code: 'R30', label: 'Houston → Lake Charles, LA', miles: 142, points: [C.houston, C.lakeCharles] },
      { region_code: 'R30', label: 'Lake Charles → Baton Rouge', miles: 128, points: [C.lakeCharles, C.batonRouge] },
      { region_code: 'R30', label: 'Baton Rouge → New Orleans', miles: 81, points: [C.batonRouge, C.newOrleans] },
      { region_code: 'R30', label: 'New Orleans → Mobile, AL', miles: 145, points: [C.newOrleans, C.mobile] },
    ],
    cities: [{ name: 'Houston', at: C.houston }, { name: 'Baton Rouge', at: C.batonRouge }, { name: 'New Orleans', at: C.newOrleans }, { name: 'Mobile', at: C.mobile }],
  },
]

const VEHICLES = [
  { key: 'sedan', label: 'Sedan', mpg: 32, grade: 'regular' as Grade, icon: Car },
  { key: 'suv', label: 'SUV', mpg: 22, grade: 'regular' as Grade, icon: CarFront },
  { key: 'box', label: 'Box truck', mpg: 10, grade: 'diesel' as Grade, icon: Package },
  { key: 'semi', label: 'Class-8 semi', mpg: 6.5, grade: 'diesel' as Grade, icon: Truck },
]

const COMPARE_PRESETS = [
  { label: 'Jun 2022 peak', date: '2022-06-13' },
  { label: '1 year ago', date: '2025-12-08' },
  { label: 'Jan 2021', date: '2021-01-04' },
]

const usd = (n: number, d = 2) => `${n < 0 ? '−' : ''}$${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })}`
const fmtDay = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

function Kpi({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'up' | 'down' }) {
  return (
    <Card>
      <CardContent>
        <div className="text-sm text-slate-500">{label}</div>
        <div className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{value}</div>
        {sub && <div className={cn('mt-1 text-xs', tone === 'up' ? 'text-rose-600' : tone === 'down' ? 'text-emerald-600' : 'text-slate-500')}>{sub}</div>}
      </CardContent>
    </Card>
  )
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return <div className="mb-2 text-xs font-medium text-slate-700">{children}</div>
}

function LegTable({ snap, mpg }: { snap: TripSnapshot; mpg: number }) {
  const t = snap.totals
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
          <th className="pb-2 font-medium">Leg</th>
          <th className="pb-2 text-right font-medium">Miles</th>
          <th className="pb-2 text-right font-medium">Gallons</th>
          <th className="pb-2 text-right font-medium">$/gal</th>
          <th className="pb-2 text-right font-medium">Cost</th>
        </tr>
      </thead>
      <tbody>
        {snap.legs.map((l, i) => (
          <tr key={i} className="border-b border-slate-100">
            <td className="py-2.5">
              <div className="font-medium text-slate-900">{l.label || REGION_META[l.region_code].short}</div>
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: REGION_META[l.region_code].color }} />
                {REGION_META[l.region_code].short} price
              </div>
            </td>
            <td className="py-2.5 text-right text-slate-600">{l.miles.toLocaleString()}</td>
            <td className="py-2.5 text-right text-slate-600">{l.gallons.toFixed(1)}</td>
            <td className="py-2.5 text-right text-slate-600">{l.price.toFixed(3)}</td>
            <td className="py-2.5 text-right font-medium text-slate-900">{usd(l.cost)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot className="text-slate-600">
        <tr><td className="pt-3" colSpan={4}>Base fuel (pre-tax)</td><td className="pt-3 text-right">{usd(t.base_fuel)}</td></tr>
        <tr><td className="pt-1" colSpan={4}>Federal excise</td><td className="pt-1 text-right">{usd(t.federal_tax)}</td></tr>
        <tr><td className="pt-1" colSpan={4}>State fuel taxes (est.)</td><td className="pt-1 text-right">{usd(t.state_tax)}</td></tr>
        <tr className="border-t border-slate-200 font-semibold text-slate-900">
          <td className="pt-2.5" colSpan={2}>Total</td>
          <td className="pt-2.5 text-right">{t.gallons.toFixed(1)}</td>
          <td className="pt-2.5 text-right">{t.avg_price.toFixed(3)}</td>
          <td className="pt-2.5 text-right">{usd(t.cost)}</td>
        </tr>
        <tr><td className="pt-2 text-xs text-slate-400" colSpan={5}>EIA prices, week of {fmtDay(snap.week_date)} · {mpg} mpg</td></tr>
      </tfoot>
    </table>
  )
}

function HistoryTooltip({ active, payload, label }: TooltipProps<number, string>) {
  if (!active || !payload?.length) return null
  const row = payload[0].payload as { cost: number; avg_price: number }
  return (
    <div className="rounded-lg border border-slate-200/80 bg-white p-3 text-xs shadow-lg shadow-slate-900/5">
      <div className="font-medium text-slate-900">Week of {fmtDay(String(label))}</div>
      <div className="mt-1 font-medium text-indigo-600">{usd(row.cost)} per trip</div>
      <div className="text-slate-500">${row.avg_price.toFixed(3)}/gal route average</div>
      <div className="mt-1 text-slate-400">Click to compare</div>
    </div>
  )
}

export default function TripSimulatorPage() {
  const { range } = useApp()
  const [corridorKey, setCorridorKey] = useState(CORRIDORS[0].key)
  const [customRegion, setCustomRegion] = useState<RegionCode>('R1X')
  const [customMiles, setCustomMiles] = useState(500)
  const [vehicleKey, setVehicleKey] = useState('semi')
  const [mpg, setMpg] = useState(6.5)
  const [grade, setGrade] = useState<Grade>('diesel')
  const [compareDate, setCompareDate] = useState('2022-06-13')
  const [fleetSize, setFleetSize] = useState(25)
  const [tripsPerMonth, setTripsPerMonth] = useState(4)
  const [legView, setLegView] = useState<'now' | 'compare'>('now')

  const corridor = CORRIDORS.find((c) => c.key === corridorKey)
  const legs: CorridorLeg[] = corridor?.legs ?? [{ region_code: customRegion, miles: customMiles, label: `Custom · ${REGION_META[customRegion].short}`, points: [] }]
  const apiLegs = legs.map(({ region_code, miles, label }) => ({ region_code, miles, label }))

  const pickVehicle = (key: string) => {
    const v = VEHICLES.find((x) => x.key === key)!
    setVehicleKey(key)
    setMpg(v.mpg)
    setGrade(v.grade)
  }

  const trip = useAsync(
    () => api.tripCost({ legs: apiLegs, mpg, fuel_grade: grade, compare_date: compareDate }),
    [JSON.stringify(apiLegs), mpg, grade, compareDate],
  )
  const now = trip.data?.current
  const then = trip.data?.compare
  const tripsPerYear = tripsPerMonth * 12 * fleetSize
  const delta = now && then ? now.totals.cost - then.totals.cost : 0

  const history = useMemo(
    () => (trip.data?.history ?? []).filter((r) => r.week_date >= range.start && r.week_date <= range.end),
    [trip.data, range.start, range.end],
  )
  const historyMax = history.reduce((m, r) => (r.cost > m.cost ? r : m), history[0] ?? { week_date: '', cost: 0, avg_price: 0 })

  const routeRegions = [...new Set(legs.map((l) => l.region_code))]
  const totalMiles = legs.reduce((s, l) => s + l.miles, 0)

  usePageExport({
    filename: `fuelpulse_trip_${corridorKey}_${grade}_${mpg}mpg.csv`,
    rows: () => history.map((r) => ({ week_date: r.week_date, trip_cost_usd: r.cost.toFixed(2), route_avg_price_gal: r.avg_price.toFixed(3) })),
  })

  const title = now
    ? `${corridor?.name ?? 'This trip'} costs $${Math.round(now.totals.cost).toLocaleString()} in fuel at this week's prices`
    : 'What will this trip cost in fuel?'

  return (
    <div className="space-y-6">
      <PageHeader view="trip" title={title}
        description={<><span className="font-medium text-slate-900">{totalMiles.toLocaleString()} miles at {mpg} mpg.</span> Price a route at real regional pump prices, compare it with any past week, and scale it up to a fleet.</>} />


      <div className="grid gap-6 xl:grid-cols-5">
        {/* Configurator */}
        <Card className="xl:col-span-2">
          <CardHeader title="Trip configuration" description="Fuel is priced at the PADD region where it's burned" />
          <CardContent className="space-y-6">
            <div>
              <FieldLabel>Route</FieldLabel>
              <div className="grid grid-cols-2 gap-2">
                {[...CORRIDORS, { key: 'custom', name: 'Custom', blurb: 'Your own mileage and region' }].map((c) => (
                  <button key={c.key} onClick={() => setCorridorKey(c.key)}
                    className={cn('rounded-lg border p-3 text-left transition-colors', corridorKey === c.key ? 'border-indigo-600 bg-indigo-50/50 ring-1 ring-indigo-600' : 'border-slate-200 hover:border-slate-300')}>
                    <div className="text-sm font-medium text-slate-900">{c.name}</div>
                    <div className="mt-0.5 text-xs leading-4 text-slate-500">{c.blurb}</div>
                  </button>
                ))}
              </div>
              {!corridor && (
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <label className="text-xs text-slate-600">Region
                    <select value={customRegion} onChange={(e) => setCustomRegion(e.target.value as RegionCode)}
                      className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-900">
                      {(Object.keys(REGION_META) as RegionCode[]).map((r) => <option key={r} value={r}>{REGION_META[r].name}</option>)}
                    </select>
                  </label>
                  <label className="text-xs text-slate-600">Miles
                    <input type="number" min={1} max={10000} value={customMiles} onChange={(e) => setCustomMiles(Math.min(10000, Math.max(1, Number(e.target.value))))}
                      className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-2 text-sm text-slate-900" />
                  </label>
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between">
                <FieldLabel>Vehicle</FieldLabel>
                <Segmented value={grade} onChange={setGrade} className="mb-2"
                  options={[{ value: 'regular', label: 'Regular' }, { value: 'premium', label: 'Premium' }, { value: 'diesel', label: 'Diesel' }]} />
              </div>
              <div className="grid grid-cols-4 gap-2">
                {VEHICLES.map((v) => {
                  const Icon = v.icon
                  const on = vehicleKey === v.key
                  return (
                    <button key={v.key} onClick={() => pickVehicle(v.key)}
                      className={cn('rounded-lg border p-2.5 text-center transition-colors', on ? 'border-indigo-600 bg-indigo-50/50 ring-1 ring-indigo-600' : 'border-slate-200 hover:border-slate-300')}>
                      <Icon className={cn('mx-auto h-5 w-5', on ? 'text-indigo-600' : 'text-slate-400')} />
                      <div className="mt-1 text-xs font-medium text-slate-900">{v.label}</div>
                      <div className="text-[11px] text-slate-500">{v.mpg} mpg</div>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="space-y-4">
              {[
                { label: 'Fuel economy', value: mpg, display: `${mpg} mpg`, min: 4, max: 50, step: 0.5, set: (n: number) => { setMpg(n); setVehicleKey('') } },
                { label: 'Fleet vehicles', value: fleetSize, display: String(fleetSize), min: 1, max: 250, step: 1, set: setFleetSize },
                { label: 'Trips per vehicle / month', value: tripsPerMonth, display: String(tripsPerMonth), min: 1, max: 30, step: 1, set: setTripsPerMonth },
              ].map((s) => (
                <div key={s.label}>
                  <div className="mb-2 flex justify-between text-xs">
                    <span className="font-medium text-slate-700">{s.label}</span>
                    <span className="font-medium text-slate-900">{s.display}</span>
                  </div>
                  <input type="range" min={s.min} max={s.max} step={s.step} value={s.value} onChange={(e) => s.set(Number(e.target.value))} />
                </div>
              ))}
            </div>

            <div>
              <FieldLabel>Compare against week of</FieldLabel>
              <div className="flex flex-wrap items-center gap-2">
                <input type="date" min="2021-01-04" max="2026-12-07" value={compareDate} onChange={(e) => e.target.value && setCompareDate(e.target.value)}
                  className="h-8 rounded-lg border border-slate-200 px-2 text-xs text-slate-700" />
                {COMPARE_PRESETS.map((p) => (
                  <button key={p.date} onClick={() => setCompareDate(p.date)} className={cn('chip', compareDate === p.date ? 'chip-on' : 'chip-off')}>{p.label}</button>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Map */}
        <Card className="xl:col-span-3">
          <CardHeader
            title={corridor?.name ?? 'Custom route'}
            description={`${totalMiles.toLocaleString()} approx. driving miles · untracked states use the U.S. average`}
            actions={routeRegions.map((r) => (
              <Badge key={r}>
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: REGION_META[r].color }} />
                {REGION_META[r].short} · {legs.filter((l) => l.region_code === r).reduce((s, l) => s + l.miles, 0).toLocaleString()} mi
              </Badge>
            ))}
          />
          <CardContent>
            <RouteMap legs={legs} cities={corridor?.cities ?? []} />
          </CardContent>
        </Card>
      </div>

      <div className={cn('grid gap-6 sm:grid-cols-2 xl:grid-cols-4 transition-opacity', trip.loading && 'opacity-60')}>
        <Kpi label="Trip fuel cost · today" value={now ? usd(now.totals.cost) : '—'}
          sub={then ? `${delta >= 0 ? '+' : '−'}${usd(Math.abs(delta))} vs ${fmtDay(then.week_date)}` : undefined} tone={delta > 0 ? 'up' : 'down'} />
        <Kpi label="Fuel burned" value={now ? `${now.totals.gallons.toFixed(1)} gal` : '—'} sub={`${GRADE_LABEL[grade]} at ${mpg} mpg`} />
        <Kpi label="Fuel cost per mile" value={now ? `$${now.totals.cost_per_mile.toFixed(3)}` : '—'} sub={now ? `Route average $${now.totals.avg_price.toFixed(3)}/gal` : undefined} />
        <Kpi label="Annual fleet fuel spend" value={now ? usd(now.totals.cost * tripsPerYear, 0) : '—'} sub={`${fleetSize} vehicles × ${tripsPerMonth} trips/month`} />
      </div>

      <div className="grid gap-6 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <CardHeader title="Cost by leg" description="Itemised fuel spend and taxes"
            actions={<Segmented value={legView} onChange={setLegView}
              options={[{ value: 'now', label: 'Today' }, { value: 'compare', label: then ? fmtDay(then.week_date) : 'Compare' }]} />} />
          <CardContent>
            {(legView === 'now' ? now : then) ? <LegTable snap={(legView === 'now' ? now : then)!} mpg={mpg} /> : <div className="h-48 animate-pulse rounded-lg bg-slate-100" />}
          </CardContent>
        </Card>

        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader title={`Today vs. ${then ? fmtDay(then.week_date) : '—'}`} />
            <CardContent>
              {now && then && (() => {
                const max = Math.max(now.totals.cost, then.totals.cost)
                const parts = [
                  { key: 'base_fuel', label: 'Base fuel', color: '#4f46e5' },
                  { key: 'federal_tax', label: 'Federal excise', color: '#a5b4fc' },
                  { key: 'state_tax', label: 'State taxes', color: '#cbd5e1' },
                ] as const
                return (
                  <div className="space-y-4">
                    {[{ label: 'Today', snap: now }, { label: fmtDay(then.week_date), snap: then }].map(({ label, snap }) => (
                      <div key={label}>
                        <div className="mb-1.5 flex justify-between text-sm">
                          <span className="text-slate-600">{label}</span>
                          <span className="font-medium text-slate-900">{usd(snap.totals.cost)}</span>
                        </div>
                        <div className="flex h-5 overflow-hidden rounded transition-all duration-300" style={{ width: `${(snap.totals.cost / max) * 100}%` }}>
                          {parts.map((p) => (
                            <div key={p.key} className="h-full border-r border-white last:border-0" title={`${p.label}: ${usd(snap.totals[p.key])}`}
                              style={{ width: `${(snap.totals[p.key] / snap.totals.cost) * 100}%`, background: p.color }} />
                          ))}
                        </div>
                      </div>
                    ))}
                    <div className="flex flex-wrap gap-4 text-xs text-slate-500">
                      {parts.map((p) => <span key={p.key} className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm" style={{ background: p.color }} />{p.label}</span>)}
                    </div>
                    <p className="rounded-lg border border-slate-200/80 bg-slate-50 p-3 text-xs leading-5 text-slate-600">
                      Taxes are cents per gallon, so they're the same {usd(now.totals.federal_tax + now.totals.state_tax)} in both weeks.
                      The whole {usd(Math.abs(delta))} {delta >= 0 ? 'increase' : 'saving'} is base fuel: crude, refining and distribution.
                    </p>
                  </div>
                )
              })()}
            </CardContent>
          </Card>

          <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
            <Card>
              <CardContent>
                <div className="text-sm text-slate-500">Price sensitivity</div>
                <div className="mt-2 text-xl font-semibold text-slate-900">{usd((now?.totals.gallons ?? 0) * 0.1 * tripsPerYear, 0)}<span className="text-sm font-normal text-slate-400">/yr</span></div>
                <p className="mt-1 text-xs leading-5 text-slate-500">Added annual fleet cost for every +10¢/gal at the pump.</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent>
                <div className="text-sm text-slate-500">Fill-up strategy</div>
                {now?.fill_strategy ? (
                  <>
                    <div className="mt-2 text-xl font-semibold text-emerald-600">{usd(now.fill_strategy.savings)}<span className="text-sm font-normal text-slate-400">/trip</span></div>
                    <p className="mt-1 text-xs leading-5 text-slate-500">
                      Upper bound if all fuel were bought in {REGION_META[now.fill_strategy.cheapest_region].short} (${now.fill_strategy.cheapest_price.toFixed(3)}), ignoring tank range.
                      ≈ {usd(now.fill_strategy.savings * tripsPerYear, 0)}/yr for the fleet.
                    </p>
                  </>
                ) : (
                  <p className="mt-2 text-xs leading-5 text-slate-500">Single-region route: every fill-up pays the same regional price.</p>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      <Card>
        <CardHeader title="This trip, priced every week" description={`${fmtDay(range.start)} – ${fmtDay(range.end)} · click any week to compare against it`} />
        <CardContent>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={history} margin={{ top: 18, right: 4, bottom: 0, left: 4 }}
                onClick={(e) => e?.activeLabel && setCompareDate(String(e.activeLabel))}>
                <defs>
                  <linearGradient id="trip-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#4f46e5" stopOpacity={0.15} />
                    <stop offset="100%" stopColor="#4f46e5" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="week_date" tickFormatter={(d) => new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', year: '2-digit' })}
                  stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={{ stroke: '#e2e8f0' }} minTickGap={50} />
                <YAxis tickFormatter={(v) => usd(v, 0)} stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} domain={['auto', 'auto']} />
                <Tooltip content={<HistoryTooltip />} cursor={{ stroke: '#cbd5e1' }} />
                <Area type="monotone" dataKey="cost" stroke="#4f46e5" strokeWidth={2} fill="url(#trip-fill)" isAnimationActive={false} />
                {then && then.week_date >= range.start && <ReferenceLine x={then.week_date} stroke="#64748b" strokeDasharray="4 3" label={{ value: 'compare', fill: '#64748b', fontSize: 10, position: 'top' }} />}
                {historyMax.week_date && (
                  <ReferenceDot x={historyMax.week_date} y={historyMax.cost} r={3.5} fill="#0f172a" stroke="#fff"
                    label={{ value: `peak ${usd(historyMax.cost, 0)}`, fill: '#0f172a', fontSize: 10, position: 'top' }} />
                )}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
