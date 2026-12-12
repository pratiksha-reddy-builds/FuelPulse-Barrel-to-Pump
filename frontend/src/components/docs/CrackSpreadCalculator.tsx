import { useState } from 'react'
import { motion } from 'framer-motion'
import { Droplet } from 'lucide-react'
import { crackSpread321 } from '../../lib/crackSpread'
import { useAnimatedNumber } from '../../hooks/useAnimatedNumber'

interface InputSpec {
  label: string
  unit: string
  min: number
  max: number
  step: number
  color: string
}

const INPUTS: Record<'wti' | 'rbob' | 'ulsd', InputSpec> = {
  wti: { label: 'WTI crude', unit: '/bbl', min: 40, max: 130, step: 1, color: 'text-bucket-crude' },
  rbob: { label: 'RBOB gasoline', unit: '/gal', min: 1.5, max: 4.5, step: 0.05, color: 'text-bucket-refining' },
  ulsd: { label: 'ULSD diesel', unit: '/gal', min: 1.5, max: 5, step: 0.05, color: 'text-bucket-distribution' },
}

function Barrels({ count, className }: { count: number; className: string }) {
  return (
    <div className="flex gap-1">
      {Array.from({ length: count }).map((_, i) => (
        <motion.div
          key={i}
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ delay: i * 0.05 }}
          className={`h-8 w-6 rounded-md ${className}`}
        />
      ))}
    </div>
  )
}

export default function CrackSpreadCalculator() {
  const [values, setValues] = useState({ wti: 75, rbob: 2.3, ulsd: 2.5 })
  const result = crackSpread321(values.wti, values.rbob, values.ulsd)
  const animated = useAnimatedNumber(result.perBarrel)

  const health =
    result.perBarrel < 10 ? { label: 'Squeezed', cls: 'text-rose-600' }
    : result.perBarrel < 30 ? { label: 'Healthy', cls: 'text-emerald-600' }
    : { label: 'Windfall', cls: 'text-indigo-600' }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-center gap-4 text-sm">
        <div className="flex flex-col items-center gap-1">
          <Barrels count={3} className="bg-bucket-crude/80" />
          <span className="text-xs text-slate-500">3 bbl crude</span>
        </div>
        <span className="text-2xl text-slate-400">→</span>
        <div className="flex flex-col items-center gap-1">
          <Barrels count={2} className="bg-bucket-refining/80" />
          <span className="text-xs text-slate-500">2 bbl gasoline</span>
        </div>
        <span className="text-2xl text-slate-400">+</span>
        <div className="flex flex-col items-center gap-1">
          <Barrels count={1} className="bg-bucket-distribution/80" />
          <span className="text-xs text-slate-500">1 bbl diesel</span>
        </div>
      </div>

      <div className="grid gap-8 md:grid-cols-2">
        <div className="space-y-5">
          {(Object.keys(INPUTS) as (keyof typeof INPUTS)[]).map((key) => {
            const spec = INPUTS[key]
            return (
              <label key={key} className="block">
                <div className="mb-1.5 flex justify-between text-sm">
                  <span className="text-slate-500">{spec.label}</span>
                  <span className={`font-bold ${spec.color}`}>
                    ${values[key].toFixed(key === 'wti' ? 0 : 2)}
                    <span className="text-xs text-slate-500">{spec.unit}</span>
                  </span>
                </div>
                <input
                  type="range"
                  min={spec.min}
                  max={spec.max}
                  step={spec.step}
                  value={values[key]}
                  onChange={(e) => setValues((v) => ({ ...v, [key]: Number(e.target.value) }))}
                />
              </label>
            )
          })}
        </div>

        <div className="flex flex-col justify-center rounded-xl bg-slate-50 p-5">
          <div className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-slate-500">
            <Droplet className="h-3.5 w-3.5" /> 3:2:1 crack spread
          </div>
          <div className="text-5xl font-bold tabular-nums text-slate-900">
            ${animated.toFixed(2)}
            <span className="text-lg text-slate-500">/bbl</span>
          </div>
          <div className="mt-1 flex justify-between text-sm">
            <span className="text-slate-500">≈ ${result.perGallon.toFixed(2)}/gal</span>
            <span className={`font-semibold ${health.cls}`}>{health.label}</span>
          </div>
          <pre className="mt-4 overflow-x-auto rounded-lg bg-slate-100 p-3 font-mono text-[11px] leading-5 text-slate-500">
{`( 2 × ${values.rbob.toFixed(2)} × 42 = ${result.gasolineBarrels.toFixed(2)}
+ 1 × ${values.ulsd.toFixed(2)} × 42 = ${result.distillateBarrel.toFixed(2)}
− 3 × ${values.wti} = ${(3 * values.wti).toFixed(2)} ) ÷ 3`}
          </pre>
        </div>
      </div>
    </div>
  )
}
