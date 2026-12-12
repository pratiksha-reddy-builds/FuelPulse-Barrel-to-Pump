import { useMemo } from 'react'
import { motion } from 'framer-motion'
import { geoAlbersUsa, geoPath } from 'd3-geo'
import { feature } from 'topojson-client'
import { STATE_REGION, topology } from './PaddMap'
import type { RegionCode } from '../types/fuel'
import { REGION_META } from '../types/fuel'

export type LonLat = [number, number]

export interface RouteLegGeo {
  region_code: RegionCode
  points: LonLat[] // waypoints; consecutive legs share their joining point
}

// Matches the projection us-atlas used to pre-project states-albers-10m (975×610).
const projection = geoAlbersUsa().scale(1300).translate([487.5, 305])
const statePath = geoPath()

export default function RouteMap({ legs, cities }: { legs: RouteLegGeo[]; cities: { name: string; at: LonLat }[] }) {
  const states = useMemo(() => feature(topology, topology.objects.states).features, [])
  const routeRegions = new Set(legs.map((l) => l.region_code))
  const project = (p: LonLat) => projection(p) ?? [0, 0]
  const key = legs.map((l) => l.points.join()).join('|')

  return (
    <svg viewBox="0 0 975 610" className="h-auto w-full">
      {states.map((s) => {
        const region = STATE_REGION[s.id as string]
        const onRoute = region && routeRegions.has(region)
        return (
          <path key={s.id} d={statePath(s) ?? ''}
            fill={region ? REGION_META[region].color : '#f1f5f9'}
            fillOpacity={region ? (onRoute ? 0.18 : 0.06) : 1}
            stroke="#ffffff" strokeWidth={0.8} className="transition-[fill-opacity] duration-500" />
        )
      })}
      {legs.map((leg, i) => {
        if (leg.points.length < 2) return null // custom routes have no geometry
        const d = 'M' + leg.points.map((p) => project(p).join(',')).join('L')
        return (
          <g key={`${key}-${i}`}>
            <path d={d} fill="none" stroke="#ffffff" strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />
            <motion.path d={d} fill="none" stroke={REGION_META[leg.region_code].color} strokeWidth={4}
              strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1 1"
              initial={{ strokeDashoffset: 1 }} animate={{ strokeDashoffset: 0 }}
              transition={{ duration: 0.9, delay: i * 0.6, ease: 'easeInOut' }} />
            <path d={d} fill="none" stroke="#ffffff" strokeOpacity={0.9} strokeWidth={1.25} strokeDasharray="2 10"
              className="animate-[dash_1.2s_linear_infinite]" />
          </g>
        )
      })}
      {cities.map((c, i) => {
        const [x, y] = project(c.at)
        const endpoint = i === 0 || i === cities.length - 1
        return (
          <g key={`${key}-${c.name}`} transform={`translate(${x},${y})`}>
            <circle r={endpoint ? 5.5 : 3.5} fill={endpoint ? '#0f172a' : '#ffffff'} stroke={endpoint ? '#ffffff' : '#0f172a'} strokeWidth={1.5} />
            <text x={8} y={-8} className={`font-sans ${endpoint ? 'fill-slate-900 text-[13px] font-semibold' : 'fill-slate-500 text-[10px]'}`}
              paintOrder="stroke" stroke="#ffffff" strokeWidth={3.5}>
              {c.name}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
