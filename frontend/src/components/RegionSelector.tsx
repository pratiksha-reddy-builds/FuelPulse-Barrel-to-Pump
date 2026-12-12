import type { RegionCode } from '../types/fuel'
import { REGION_META } from '../types/fuel'

const ORDER: RegionCode[] = ['NUS', 'R1X', 'R30', 'R50']

interface RegionSelectorProps {
  selected: RegionCode[]
  locked: RegionCode // the focus region can't be removed from the chart
  onChange: (next: RegionCode[]) => void
}

export default function RegionSelector({ selected, locked, onChange }: RegionSelectorProps) {
  const toggle = (r: RegionCode) => {
    if (r === locked) return
    onChange(selected.includes(r) ? selected.filter((x) => x !== r) : ORDER.filter((x) => x === r || selected.includes(x)))
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {ORDER.map((r) => {
        const on = selected.includes(r)
        return (
          <button
            key={r}
            onClick={() => toggle(r)}
            title={r === locked ? 'Focus region — pick another on the map to change' : undefined}
            className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
              on ? 'border-slate-300 bg-white text-slate-900 shadow-sm' : 'border-slate-200 bg-slate-50 text-slate-400 hover:text-slate-700'
            }`}
          >
            <span className="h-2 w-2 rounded-full" style={{ background: on ? REGION_META[r].color : 'transparent', boxShadow: `inset 0 0 0 1.5px ${REGION_META[r].color}` }} />
            {REGION_META[r].short}
          </button>
        )
      })}
    </div>
  )
}
