import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'

export const COVERAGE_START = '2021-01-04'
export const COVERAGE_END = '2026-12-07'

export interface DateRange {
  key: string
  label: string
  start: string
  end: string
}

const yearsBack = (n: number) => {
  const d = new Date(COVERAGE_END + 'T00:00:00')
  d.setFullYear(d.getFullYear() - n)
  return d.toISOString().slice(0, 10)
}

export const RANGE_PRESETS: DateRange[] = [
  { key: '1y', label: 'Last 12 months', start: yearsBack(1), end: COVERAGE_END },
  { key: '2y', label: 'Last 2 years', start: yearsBack(2), end: COVERAGE_END },
  { key: '3y', label: 'Last 3 years', start: yearsBack(3), end: COVERAGE_END },
  { key: 'all', label: 'All data (2021–2026)', start: COVERAGE_START, end: COVERAGE_END },
]

export interface PageExport {
  filename: string
  rows: () => Record<string, unknown>[]
}

interface AppContextValue {
  range: DateRange
  setRange: (r: DateRange) => void
  exportRef: React.MutableRefObject<PageExport | null>
}

const AppContext = createContext<AppContextValue | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [range, setRange] = useState<DateRange>(RANGE_PRESETS[2])
  const exportRef = useRef<PageExport | null>(null)
  return <AppContext.Provider value={{ range, setRange, exportRef }}>{children}</AppContext.Provider>
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used inside AppProvider')
  return ctx
}

/** Registers what the header's "Export CSV" button downloads while this page is mounted. */
export function usePageExport(exp: PageExport) {
  const { exportRef } = useApp()
  const latest = useRef(exp)
  latest.current = exp
  useEffect(() => {
    exportRef.current = { filename: latest.current.filename, rows: () => latest.current.rows() }
    return () => {
      exportRef.current = null
    }
  }, [exportRef])
}
