import axios from 'axios'
import type {
  AnatomyRow,
  CrudeBenchmark,
  FuelType,
  Grade,
  KpiResponse,
  PaddSnapshot,
  RegionCode,
  RegionSnapshot,
  TimeseriesResponse,
  TripCostResponse,
  TripLeg,
} from '../types/fuel'

// Vite proxies /api to the FastAPI server on :8000 (see vite.config.ts).
const http = axios.create({ baseURL: '/api', paramsSerializer: { indexes: null } })

export const api = {
  coverage: () => http.get<{ start_date: string; end_date: string; rows: number }>('/coverage').then((r) => r.data),
  padds: () => http.get<PaddSnapshot[]>('/padds').then((r) => r.data),
  kpis: (region: RegionCode) => http.get<KpiResponse>('/kpis', { params: { region } }).then((r) => r.data),
  regions: (grade: Grade) => http.get<RegionSnapshot[]>('/regions', { params: { grade } }).then((r) => r.data),
  timeseries: (params: {
    regions: RegionCode[]
    grade: Grade
    start_date?: string
    end_date?: string
    crude_lag_weeks: number
    focus_region: RegionCode
  }) => http.get<TimeseriesResponse>('/timeseries', { params }).then((r) => r.data),
  anatomy: (fuel_type: FuelType, crude: CrudeBenchmark) =>
    http.get<AnatomyRow[]>('/anatomy', { params: { fuel_type, crude } }).then((r) => r.data),
  tripCost: (body: { legs: TripLeg[]; mpg: number; fuel_grade: Grade; compare_date?: string }) =>
    http.post<TripCostResponse>('/trip-cost', body).then((r) => r.data),
}
