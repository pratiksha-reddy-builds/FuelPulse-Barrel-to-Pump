import { useMemo, useState } from 'react'
import { geoPath } from 'd3-geo'
import { feature, merge } from 'topojson-client'
import { topology, rampColor } from '../PaddMap'
import Segmented from '../Segmented'
import { Badge } from '../ui/badge'
import { cn } from '../../lib/utils'
import type { PaddCode, PaddSnapshot } from '../../types/fuel'

// EIA's PADD sub-district membership, by state FIPS code.
const PADD_STATES: Record<PaddCode, string[]> = {
  R1X: ['09', '23', '25', '33', '44', '50'],
  R1Y: ['10', '11', '24', '34', '36', '42'],
  R1Z: ['12', '13', '37', '45', '51', '54'],
  R20: ['17', '18', '19', '20', '21', '26', '27', '29', '31', '38', '39', '40', '46', '47', '55'],
  R30: ['01', '05', '22', '28', '35', '48'],
  R40: ['08', '16', '30', '49', '56'],
  R50: ['02', '04', '06', '15', '32', '41', '53'],
}
const STATE_TO_PADD = Object.fromEntries(
  Object.entries(PADD_STATES).flatMap(([padd, fips]) => fips.map((f) => [f, padd as PaddCode])),
) as Record<string, PaddCode>
const NON_CONTIGUOUS = new Set(['02', '15'])
const LABEL_OFFSET: Partial<Record<PaddCode, [number, number]>> = { R1X: [-8, -72], R1Y: [10, 4] }

const TRACKED: PaddCode[] = ['R1X', 'R30', 'R50']

export const PADD_INFO: Record<PaddCode, { short: string; padd: string; states: string; story: string; watch: string }> = {
  R1X: {
    short: 'New England', padd: 'PADD 1A', states: 'CT, ME, MA, NH, RI, VT',
    story: 'No local refineries. Fuel arrives by barge and tanker from New York Harbor, Canada and imports, adding freight and terminal costs to every gallon.',
    watch: 'Winter: heating oil competes with diesel for the same distillate barrels.',
  },
  R1Y: {
    short: 'Central Atlantic', padd: 'PADD 1B', states: 'DE, DC, MD, NJ, NY, PA',
    story: "Home to New York Harbor, the East Coast's main fuel trading and storage hub, and the end of the Colonial Pipeline. A few refineries along the Delaware River; the rest arrives by pipeline from the Gulf and by tanker.",
    watch: 'New York Harbor inventories, which set the wholesale price for the whole Northeast.',
  },
  R1Z: {
    short: 'Lower Atlantic', padd: 'PADD 1C', states: 'FL, GA, NC, SC, VA, WV',
    story: 'Almost no local refining. Supplied mainly by the Colonial and Plantation pipelines from the Gulf Coast; Florida relies largely on tankers and barges.',
    watch: 'Pipeline disruptions: the May 2021 Colonial Pipeline shutdown caused shortages across the Southeast.',
  },
  R20: {
    short: 'Midwest', padd: 'PADD 2', states: 'IL, IN, IA, KS, KY, MI, MN, MO, NE, ND, OH, OK, SD, TN, WI',
    story: 'Large refineries around Chicago, the Ohio Valley and Oklahoma run on Canadian and domestic crude. Cushing, Oklahoma is the delivery point for WTI crude futures.',
    watch: 'Outages at a few very large refineries can move the whole region within days.',
  },
  R30: {
    short: 'Gulf Coast', padd: 'PADD 3', states: 'AL, AR, LA, MS, NM, TX',
    story: 'More than half of U.S. refining capacity. Refineries sit next to the pumps and feed pipelines to the East Coast and Midwest, so pre-tax prices are the lowest in the country.',
    watch: 'Hurricane season: a storm that shuts refineries hits every region downstream.',
  },
  R40: {
    short: 'Rocky Mountain', padd: 'PADD 4', states: 'CO, ID, MT, UT, WY',
    story: 'The smallest market, served by a handful of small refineries and limited pipelines. Thin supply means local outages move prices more than elsewhere.',
    watch: 'Refinery maintenance and winter weather in a thinly supplied region.',
  },
  R50: {
    short: 'West Coast', padd: 'PADD 5', states: 'AK, AZ, CA, HI, NV, OR, WA',
    story: "An \"energy island\" with no pipeline link to Gulf refineries. California's CARB gasoline is made by only a few refineries, so one unplanned shutdown can spike prices.",
    watch: 'Refinery outages and closures in California.',
  },
}

const path = geoPath()

export default function PaddOverviewMap({ padds }: { padds: PaddSnapshot[] | null }) {
  const [grade, setGrade] = useState<'regular_gas' | 'diesel_ulsd'>('regular_gas')
  const [selected, setSelected] = useState<PaddCode>('R1X')
  const [hover, setHover] = useState<PaddCode | null>(null)

  const states = useMemo(() => feature(topology, topology.objects.states).features, [])
  const geo = useMemo(() => {
    const out = {} as Record<PaddCode, { outline: string; label: [number, number] }>
    for (const code of Object.keys(PADD_STATES) as PaddCode[]) {
      const geoms = topology.objects.states.geometries.filter((g) => STATE_TO_PADD[g.id as string] === code)
      const contiguous = geoms.filter((g) => !NON_CONTIGUOUS.has(g.id as string))
      const [cx, cy] = path.centroid(merge(topology, contiguous as Parameters<typeof merge>[1]))
      const [dx, dy] = LABEL_OFFSET[code] ?? [0, 0]
      out[code] = { outline: path(merge(topology, geoms as Parameters<typeof merge>[1])) ?? '', label: [cx + dx, cy + dy] }
    }
    return out
  }, [])

  const byCode = Object.fromEntries((padds ?? []).map((p) => [p.region_code, p])) as Record<string, PaddSnapshot>
  const regional = (padds ?? []).filter((p) => p.region_code !== 'NUS')
  const ranked = [...regional].sort((a, b) => a[grade] - b[grade])
  // Colour by rank, not raw price: the West Coast outlier would otherwise wash out the other six regions.
  const color = (code: PaddCode) => {
    const i = ranked.findIndex((p) => p.region_code === code)
    return i < 0 ? '#e2e8f0' : rampColor(0.08 + (0.92 * i) / Math.max(1, ranked.length - 1))
  }

  const active = hover ?? selected
  const info = PADD_INFO[active]
  const snap = byCode[active]
  const us = byCode.NUS
  const rank = ranked.findIndex((p) => p.region_code === active) + 1

  return (
    <div className="grid gap-6 xl:grid-cols-5">
      <div className="xl:col-span-3">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>Cheapest</span>
            <span className="h-1.5 w-20 rounded-full" style={{ background: `linear-gradient(90deg, ${rampColor(0)}, ${rampColor(0.5)}, ${rampColor(1)})` }} />
            <span>Priciest</span>
          </div>
          <Segmented value={grade} onChange={setGrade} options={[{ value: 'regular_gas', label: 'Regular' }, { value: 'diesel_ulsd', label: 'Diesel' }]} />
        </div>
        <svg viewBox="0 0 975 610" className="h-auto w-full" onMouseLeave={() => setHover(null)}>
          {states.map((s) => {
            const code = STATE_TO_PADD[s.id as string]
            return (
              <path key={s.id} d={path(s) ?? ''} fill={color(code)} stroke="#ffffff" strokeWidth={0.6}
                className="cursor-pointer"
                onMouseEnter={() => setHover(code)} onClick={() => setSelected(code)} />
            )
          })}
          {(Object.keys(geo) as PaddCode[]).map((code) => (
            <path key={code} d={geo[code].outline} fill="none" pointerEvents="none"
              stroke={code === active ? '#0f172a' : '#ffffff'} strokeWidth={code === active ? 2 : 1.6} />
          ))}
          {/* Draw the active outline last so it sits on top of its neighbours. */}
          <path d={geo[active].outline} fill="none" stroke="#0f172a" strokeWidth={2} pointerEvents="none" />
          {(Object.keys(geo) as PaddCode[]).map((code) => {
            const p = byCode[code]
            if (!p) return null
            const [x, y] = geo[code].label
            return (
              <g key={code} transform={`translate(${x},${y})`} className="pointer-events-none">
                <rect x={-50} y={-19} width={100} height={38} rx={8} fill="#ffffff" stroke={code === active ? '#4f46e5' : '#e2e8f0'} strokeWidth={code === active ? 1.5 : 1} />
                <text textAnchor="middle" y={-3} className="fill-slate-500 text-[10px] font-medium">{PADD_INFO[code].short}</text>
                <text textAnchor="middle" y={12} className="fill-slate-900 text-[13px] font-semibold" style={{ fontVariantNumeric: 'tabular-nums' }}>
                  ${p[grade].toFixed(3)}
                </text>
              </g>
            )
          })}
        </svg>
      </div>

      <div className="space-y-5 xl:col-span-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-semibold text-slate-900">{info.short}</h3>
            <Badge>{info.padd}</Badge>
            {TRACKED.includes(active) && <Badge tone="primary">In Explorer, Anatomy & Trip Lab</Badge>}
          </div>
          <p className="mt-1 text-xs text-slate-500">{info.states}</p>
        </div>

        {snap && (
          <div className="grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-slate-200/80 bg-slate-200/80">
            {[
              { label: grade === 'regular_gas' ? 'Regular' : 'Diesel', value: `$${snap[grade].toFixed(3)}` },
              { label: 'vs U.S. avg', value: us ? `${snap[grade] - us[grade] >= 0 ? '+' : '−'}${Math.abs((snap[grade] - us[grade]) * 100).toFixed(1)}¢` : '—' },
              { label: 'Price rank', value: `${rank} of ${ranked.length}` },
            ].map((s) => (
              <div key={s.label} className="bg-white p-3">
                <div className="text-xs text-slate-500">{s.label}</div>
                <div className="mt-1 text-base font-semibold text-slate-900">{s.value}</div>
              </div>
            ))}
          </div>
        )}

        <p className="text-sm leading-6 text-slate-600">{info.story}</p>
        <p className="text-sm leading-6 text-slate-600"><span className="font-medium text-slate-900">Watch for: </span>{info.watch}</p>

        <div>
          <div className="eyebrow mb-2">All regions, {grade === 'regular_gas' ? 'regular' : 'diesel'}</div>
          <div className="divide-y divide-slate-100 rounded-lg border border-slate-200/80">
            {ranked.map((p) => {
              const code = p.region_code as PaddCode
              return (
                <button key={code} onClick={() => setSelected(code)} onMouseEnter={() => setHover(code)} onMouseLeave={() => setHover(null)}
                  className={cn('flex w-full items-center gap-3 px-3 py-2 text-left text-sm transition-colors', code === active ? 'bg-indigo-50/60' : 'hover:bg-slate-50')}>
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ background: color(code) }} />
                  <span className="flex-1 text-slate-700">{PADD_INFO[code].short}</span>
                  <span className="text-xs text-slate-400">{PADD_INFO[code].padd}</span>
                  <span className="w-16 text-right font-medium text-slate-900">${p[grade].toFixed(3)}</span>
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
