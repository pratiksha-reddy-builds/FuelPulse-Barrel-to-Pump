import { useMemo, useState } from 'react'
import { geoPath } from 'd3-geo'
import { feature, merge } from 'topojson-client'
import type { GeometryCollection, Topology } from 'topojson-specification'
import usTopology from 'us-atlas/states-albers-10m.json'
import type { Grade, RegionCode, RegionSnapshot } from '../types/fuel'
import { GRADE_LABEL, REGION_META } from '../types/fuel'

// State FIPS codes per tracked PADD region.
export const STATE_REGION: Record<string, Exclude<RegionCode, 'NUS'>> = {
  '09': 'R1X', '23': 'R1X', '25': 'R1X', '33': 'R1X', '44': 'R1X', '50': 'R1X',
  '01': 'R30', '05': 'R30', '22': 'R30', '28': 'R30', '35': 'R30', '48': 'R30',
  '02': 'R50', '04': 'R50', '06': 'R50', '15': 'R50', '32': 'R50', '41': 'R50', '53': 'R50',
}
const NON_CONTIGUOUS = new Set(['02', '15'])
// Nudge labels off tiny New England into the Atlantic.
const LABEL_OFFSET: Partial<Record<RegionCode, [number, number]>> = { R1X: [0, 95] }

export const topology = usTopology as unknown as Topology<{ states: GeometryCollection<{ name: string }> }>
const path = geoPath() // atlas is pre-projected to Albers USA, 975×610

// Cheap → expensive ramp: light → deep indigo.
export const RAMP = [
  [224, 231, 255],
  [129, 140, 248],
  [55, 48, 163],
]
export function rampColor(t: number) {
  const x = Math.min(1, Math.max(0, t)) * (RAMP.length - 1)
  const i = Math.min(Math.floor(x), RAMP.length - 2)
  const f = x - i
  const c = RAMP[i].map((v, k) => Math.round(v + (RAMP[i + 1][k] - v) * f))
  return `rgb(${c.join(',')})`
}

interface PaddMapProps {
  snapshot: RegionSnapshot[] | null
  grade: Grade
  focus: RegionCode
  onSelect: (r: RegionCode) => void
}

export default function PaddMap({ snapshot, grade, focus, onSelect }: PaddMapProps) {
  const [hover, setHover] = useState<{ x: number; y: number; name: string; region?: RegionCode } | null>(null)

  const states = useMemo(() => feature(topology, topology.objects.states).features, [])
  const labels = useMemo(
    () =>
      (['R1X', 'R30', 'R50'] as const).map((region) => {
        const geoms = topology.objects.states.geometries.filter(
          (g) => STATE_REGION[g.id as string] === region && !NON_CONTIGUOUS.has(g.id as string),
        )
        const [cx, cy] = path.centroid(merge(topology, geoms as Parameters<typeof merge>[1]))
        const [dx, dy] = LABEL_OFFSET[region] ?? [0, 0]
        return { region, x: cx + dx, y: cy + dy }
      }),
    [],
  )

  const priceOf = (r: RegionCode) => snapshot?.find((s) => s.region_code === r)
  const prices = snapshot?.map((s) => s.price) ?? []
  const [lo, hi] = [Math.min(...prices), Math.max(...prices)]
  const colorFor = (r: RegionCode) => {
    const p = priceOf(r)?.price
    return p === undefined ? '#e2e8f0' : rampColor((p - lo) / (hi - lo || 1))
  }

  return (
    <div className="relative" onMouseLeave={() => setHover(null)}>
      <svg viewBox="0 0 975 610" className="h-auto w-full">
        {states.map((s) => {
          const region = STATE_REGION[s.id as string]
          const active = region === focus
          return (
            <path
              key={s.id}
              d={path(s) ?? ''}
              fill={region ? colorFor(region) : '#f1f5f9'}
              fillOpacity={1}
              stroke={active ? '#0f172a' : '#ffffff'}
              strokeWidth={active ? 1.5 : 0.8}
              className={`transition-[fill-opacity,fill] duration-300 ${region ? 'cursor-pointer hover:opacity-80' : ''}`}
              onClick={() => onSelect(region ?? 'NUS')}
              onMouseMove={(e) => {
                const box = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect()
                setHover({ x: e.clientX - box.left, y: e.clientY - box.top, name: s.properties.name, region })
              }}
            />
          )
        })}
        {labels.map(({ region, x, y }) => {
          const snap = priceOf(region)
          if (!snap) return null
          const active = region === focus
          return (
            <g key={region} transform={`translate(${x},${y})`} className="pointer-events-none">
              <rect x={-46} y={-18} width={92} height={36} rx={8} fill="#ffffff"
                stroke={active ? '#4f46e5' : '#e2e8f0'} strokeWidth={active ? 1.5 : 1} />
              <text textAnchor="middle" y={-2} className="fill-slate-500 font-sans text-[10px] font-medium">
                {REGION_META[region].short}
              </text>
              <text textAnchor="middle" y={12} className="fill-slate-900 font-sans text-[13px] font-semibold" style={{ fontVariantNumeric: 'tabular-nums' }}>
                ${snap.price.toFixed(3)}
              </text>
            </g>
          )
        })}
      </svg>

      {hover && (
        <div
          className="pointer-events-none absolute z-10 min-w-[160px] -translate-x-1/2 -translate-y-[calc(100%+12px)] rounded-lg border border-slate-200/80 bg-white px-3 py-2 text-xs shadow-lg shadow-slate-900/5"
          style={{ left: hover.x, top: hover.y }}
        >
          <div className="font-semibold text-slate-900">{hover.name}</div>
          {hover.region ? (
            <>
              <div className="text-slate-500">{REGION_META[hover.region].name}</div>
              <div className="mt-1 font-medium text-indigo-600">
                {GRADE_LABEL[grade]} ${priceOf(hover.region)?.price.toFixed(3)}
              </div>
            </>
          ) : (
            <div className="text-slate-400">Not tracked · click for U.S. average</div>
          )}
        </div>
      )}

      <div className="mt-1 flex items-center gap-2 text-[10px] text-slate-500">
        <span>Cheaper</span>
        <span className="h-1.5 w-24 rounded-full" style={{ background: `linear-gradient(90deg, ${rampColor(0)}, ${rampColor(0.5)}, ${rampColor(1)})` }} />
        <span>Pricier</span>
      </div>
    </div>
  )
}
