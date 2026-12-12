import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Snowflake, Sun, Wrench } from 'lucide-react'

type Phase = 'winter' | 'transition' | 'summer'

const PHASE_STYLE: Record<Phase, { bar: string; label: string; icon: typeof Sun }> = {
  winter: { bar: 'bg-sky-500/70', label: 'Winter blend', icon: Snowflake },
  transition: { bar: 'bg-amber-500/70', label: 'Transition', icon: Wrench },
  summer: { bar: 'bg-rose-500/70', label: 'Summer blend', icon: Sun },
}

const MONTHS: { m: string; phase: Phase; note: string }[] = [
  { m: 'Jan', phase: 'winter', note: 'Higher-RVP winter gasoline; cheap butane is blended back in. In New England, heating oil demand pulls on diesel supply.' },
  { m: 'Feb', phase: 'winter', note: 'Peak heating season — cold snaps can spike distillate (diesel/heating oil) prices in the Northeast.' },
  { m: 'Mar', phase: 'transition', note: 'Refinery maintenance season starts, trimming supply just before driving season.' },
  { m: 'Apr', phase: 'transition', note: 'Refineries start producing lower-RVP summer gasoline. Spring price run-up is common.' },
  { m: 'May', phase: 'transition', note: 'Terminals must hold summer-grade gasoline from May 1 so stations are stocked in time.' },
  { m: 'Jun', phase: 'summer', note: 'Retail summer season begins June 1. Lower-RVP gasoline costs more to make.' },
  { m: 'Jul', phase: 'summer', note: 'Peak driving season — highest gasoline demand of the year.' },
  { m: 'Aug', phase: 'summer', note: 'Peak hurricane risk for Gulf Coast refineries begins.' },
  { m: 'Sep', phase: 'transition', note: 'Retail summer season ends September 15; switch back to winter blend begins.' },
  { m: 'Oct', phase: 'winter', note: 'Winter blend and butane blending return, usually easing gasoline prices.' },
  { m: 'Nov', phase: 'winter', note: 'Distillate stocks build for heating season in the Northeast.' },
  { m: 'Dec', phase: 'winter', note: 'Holiday travel lifts demand, but winter blend keeps gasoline cheaper to make.' },
]

export default function SeasonalityTimeline() {
  const [index, setIndex] = useState(new Date().getMonth())
  const month = MONTHS[index]
  const style = PHASE_STYLE[month.phase]
  const Icon = style.icon

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-4 text-xs">
        {(Object.keys(PHASE_STYLE) as Phase[]).map((p) => (
          <span key={p} className="flex items-center gap-1.5 text-slate-500">
            <span className={`h-2.5 w-2.5 rounded-sm ${PHASE_STYLE[p].bar}`} />
            {PHASE_STYLE[p].label}
          </span>
        ))}
      </div>

      <div className="grid grid-cols-12 gap-1">
        {MONTHS.map((mo, i) => (
          <button key={mo.m} onClick={() => setIndex(i)} className="group flex flex-col items-center gap-2">
            <motion.div
              animate={{ height: i === index ? 56 : 36, opacity: i === index ? 1 : 0.55 }}
              className={`w-full rounded-md ${PHASE_STYLE[mo.phase].bar} group-hover:opacity-100`}
            />
            <span className={`text-[10px] font-semibold sm:text-xs ${i === index ? 'text-slate-900' : 'text-slate-500'}`}>
              {mo.m}
            </span>
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={month.m}
          initial={{ opacity: 0, x: 10 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -10 }}
          transition={{ duration: 0.18 }}
          className="mt-6 flex gap-4 rounded-xl bg-slate-50 p-5"
        >
          <div className={`h-fit rounded-xl p-2.5 ${style.bar}`}>
            <Icon className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900">
              {month.m} · {style.label}
            </div>
            <p className="mt-1 text-sm leading-6 text-slate-500">{month.note}</p>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  )
}
