// Mirrors the FastAPI response shapes in backend/main.py.

export type RegionCode = 'NUS' | 'R1X' | 'R30' | 'R50'
export type Grade = 'regular' | 'premium' | 'diesel'

export const REGION_META: Record<RegionCode, { name: string; short: string; color: string }> = {
  NUS: { name: 'U.S. Average', short: 'U.S.', color: '#94a3b8' },
  R1X: { name: 'New England (PADD 1A)', short: 'New England', color: '#4f46e5' },
  R30: { name: 'Gulf Coast (PADD 3)', short: 'Gulf Coast', color: '#0d9488' },
  R50: { name: 'West Coast (PADD 5)', short: 'West Coast', color: '#d97706' },
}

export const GRADE_LABEL: Record<Grade, string> = {
  regular: 'Regular',
  premium: 'Premium',
  diesel: 'Diesel (ULSD)',
}

export interface WeekRow {
  week_date: string
  regular_gas: number
  premium_gas: number
  diesel_ulsd: number
  wti_crude_bbl: number
  wti_crude_gal: number
  retail_crude_spread: number
}

export interface KpiResponse {
  region_code: RegionCode
  week_date: string
  latest: WeekRow
  previous: WeekRow
  vs_us: { regular_gas: number; diesel_ulsd: number }
  history: WeekRow[]
}

export interface RegionSnapshot {
  region_code: RegionCode
  region_name: string
  week_date: string
  price: number
  wow: number
  yoy: number | null
}

export type SeriesRow = { week_date: string; wti_gal: number; wti_bbl: number; wti_gal_lagged: number | null } & Partial<
  Record<RegionCode, number>
>

export interface TimeseriesStats {
  focus_region: RegionCode
  levels_r: number | null
  changes_r: number | null
  best_lag_weeks: number
  pass_through: { up_ratio: number | null; down_ratio: number | null; up_weeks: number; down_weeks: number }
}

export interface TimeseriesResponse {
  rows: SeriesRow[]
  stats: TimeseriesStats
}

export type FuelType = 'gas' | 'diesel'
export type CrudeBenchmark = 'wti' | 'brent'

export interface AnatomyRow {
  month: string
  region_code: RegionCode
  spot_hub: string
  weeks: number
  retail: number
  spot: number
  crude: number
  refining: number
  distribution: number
  federal_tax: number
  state_tax: number
  taxes: number
}

export interface TripLeg {
  region_code: RegionCode
  miles: number
  label: string
}

export interface TripLegResult extends TripLeg {
  gallons: number
  price: number
  cost: number
  federal_tax: number
  state_tax: number
  base_fuel: number
}

export interface TripSnapshot {
  week_date: string
  legs: TripLegResult[]
  totals: {
    miles: number
    gallons: number
    cost: number
    federal_tax: number
    state_tax: number
    base_fuel: number
    avg_price: number
    cost_per_mile: number
  }
  fill_strategy: { cheapest_region: RegionCode; cheapest_price: number; savings: number } | null
}

export interface TripCostResponse {
  current: TripSnapshot
  compare: TripSnapshot | null
  history: { week_date: string; cost: number; avg_price: number }[]
}

export type PaddCode = 'R1X' | 'R1Y' | 'R1Z' | 'R20' | 'R30' | 'R40' | 'R50'

export interface PaddSnapshot {
  region_code: PaddCode | 'NUS'
  region_name: string
  week_date: string
  regular_gas: number
  diesel_ulsd: number
  regular_wow: number
  regular_yoy: number | null
  diesel_wow: number
}
