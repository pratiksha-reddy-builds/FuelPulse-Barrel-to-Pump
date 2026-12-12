import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Fuel, SlidersHorizontal } from 'lucide-react'
import {
  FEDERAL_GAS_TAX,
  GALLONS_PER_BARREL,
  STATE_TAX_TIERS,
  buildAGallon,
  type GallonBucket,
} from '../lib/buildAGallon'
import { useAnimatedNumber } from '../hooks/useAnimatedNumber'

const BUCKET_BG: Record<GallonBucket['key'], string> = {
  crude: 'bg-bucket-crude',
  refining: 'bg-bucket-refining',
  distribution: 'bg-bucket-distribution',
  taxes: 'bg-bucket-taxes',
}

const SCENARIOS = [
  { label: 'Cheap crude', wti: 45 },
  { label: '2023 avg', wti: 78 },
  { label: 'June 2022 peak', wti: 120 },
]

const usd = (n: number) => `$${n.toFixed(2)}`
const pct = (n: number) => `${Math.round(n * 100)}%`

// Pump signs quote to a tenth of a cent, almost always ending in 9/10.
function PumpDisplay({ price, preTax }: { price: number; preTax: number }) {
  const animated = useAnimatedNumber(price)
  const animatedPreTax = useAnimatedNumber(preTax)
  return (
    <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-5">
      <div className="mb-2 flex items-center justify-between eyebrow">
        <span>Regular · 87</span>
        <span className="flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> live
        </span>
      </div>
      <div className="text-5xl font-semibold tracking-tight text-slate-900">
        ${animated.toFixed(2)}
        <sup className="ml-0.5 align-super text-xl font-medium text-slate-500">9</sup>
      </div>
      <div className="mt-3 flex justify-between text-xs text-indigo-600">
        <span>PRE-TAX {usd(animatedPreTax)}</span>
        <span>PER GAL</span>
      </div>
    </div>
  )
}

function GallonJug({ buckets }: { buckets: GallonBucket[] }) {
  return (
    <div className="relative mx-auto w-44">
      <div className="mx-auto h-5 w-14 rounded-t-lg border-2 border-b-0 border-slate-300 bg-slate-100" />
      <div className="relative flex h-72 flex-col-reverse overflow-hidden rounded-b-[2.5rem] rounded-t-2xl border-2 border-slate-300 bg-slate-50">
        {buckets.map((b) => (
          <motion.div
            key={b.key}
            layout
            className={`${BUCKET_BG[b.key]} relative flex items-center justify-center overflow-hidden`}
            animate={{ height: `${b.share * 100}%` }}
            transition={{ type: 'spring', stiffness: 120, damping: 18 }}
          >
            <span className="relative z-10 text-xs font-semibold text-white [text-shadow:0_1px_2px_rgba(15,23,42,0.45)]">
              {b.share >= 0.08 && pct(b.share)}
            </span>
            
          </motion.div>
        ))}
      </div>
      <div className="absolute -right-6 top-16 h-24 w-8 rounded-r-full border-2 border-l-0 border-slate-300" />
    </div>
  )
}

export default function BuildAGallonWidget({ bare = false }: { bare?: boolean }) {
  const [wti, setWti] = useState(78)
  const [taxTier, setTaxTier] = useState(STATE_TAX_TIERS[1].key)
  const [refining, setRefining] = useState(0.55)
  const [distribution, setDistribution] = useState(0.5)
  const [showAssumptions, setShowAssumptions] = useState(false)

  const stateTax = STATE_TAX_TIERS.find((t) => t.key === taxTier)!.perGallon
  const result = useMemo(
    () => buildAGallon({ wtiPerBarrel: wti, refiningMargin: refining, distributionMargin: distribution, stateTax }),
    [wti, refining, distribution, stateTax],
  )
  // Layers stack bottom-up: crude at the bottom, taxes on top.
  const crudePerGallon = wti / GALLONS_PER_BARREL

  return (
    <div className={bare ? '' : 'card p-6'}>
      <div className={bare ? 'hidden' : 'mb-6 flex items-center gap-3'}>
        <div className="rounded-xl bg-indigo-50 p-2">
          <Fuel className="h-5 w-5 text-indigo-600" />
        </div>
        <div>
          <h3 className="text-lg font-bold text-slate-900">Build-a-Gallon</h3>
          <p className="text-xs text-slate-500">Move crude, pick a tax tier, watch the gallon refill.</p>
        </div>
      </div>

      <div className="grid items-center gap-8 lg:grid-cols-[1fr_auto_1fr]">
        {/* Controls */}
        <div className="space-y-6">
          <div>
            <div className="mb-2 flex items-baseline justify-between">
              <span className="text-sm font-medium text-slate-700">WTI crude</span>
              <span className="text-2xl font-bold text-slate-900">
                ${wti}
                <span className="text-sm text-slate-500">/bbl</span>
              </span>
            </div>
            <input type="range" min={40} max={130} value={wti} onChange={(e) => setWti(Number(e.target.value))} />
            <div className="mt-3 flex flex-wrap gap-2">
              {SCENARIOS.map((s) => (
                <button
                  key={s.label}
                  onClick={() => setWti(s.wti)}
                  className={`chip ${wti === s.wti ? 'chip-on' : 'chip-off'}`}
                >
                  {s.label} · ${s.wti}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="mb-2 block text-sm font-medium text-slate-700">State tax tier</span>
            <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1">
              {STATE_TAX_TIERS.map((tier) => (
                <button
                  key={tier.key}
                  onClick={() => setTaxTier(tier.key)}
                  className="relative rounded-lg px-2 py-2 text-xs font-semibold"
                >
                  {taxTier === tier.key && (
                    <motion.span
                      layoutId="tax-tier-pill"
                      className="absolute inset-0 rounded-lg bg-white shadow-sm ring-1 ring-slate-200"
                      transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                    />
                  )}
                  <span className={`relative ${taxTier === tier.key ? 'text-indigo-600' : 'text-slate-500'}`}>
                    {tier.label}
                    <span className="block font-normal">{usd(tier.perGallon)}</span>
                  </span>
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-slate-500">
              {STATE_TAX_TIERS.find((t) => t.key === taxTier)!.example} · illustrative tiers
            </p>
          </div>

          <button
            onClick={() => setShowAssumptions((s) => !s)}
            className="flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-600"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {showAssumptions ? 'Hide' : 'Tweak'} margin assumptions
          </button>
          {showAssumptions && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="space-y-4 rounded-xl border border-dashed border-slate-300 p-4"
            >
              {[
                { label: 'Refining margin', value: refining, set: setRefining, min: 0.2, max: 1.2 },
                { label: 'Distribution & marketing', value: distribution, set: setDistribution, min: 0.25, max: 0.9 },
              ].map((s) => (
                <label key={s.label} className="block">
                  <div className="mb-1.5 flex justify-between text-xs">
                    <span className="text-slate-500">{s.label}</span>
                    <span className="text-slate-900">{usd(s.value)}/gal</span>
                  </div>
                  <input
                    type="range"
                    min={s.min}
                    max={s.max}
                    step={0.05}
                    value={s.value}
                    onChange={(e) => s.set(Number(e.target.value))}
                  />
                </label>
              ))}
            </motion.div>
          )}
        </div>

        {/* Jug */}
        <GallonJug buckets={result.buckets} />

        {/* Readout */}
        <div className="space-y-4">
          <PumpDisplay price={result.pumpPrice} preTax={result.preTaxPrice} />
          <ul className="space-y-2">
            {[...result.buckets].reverse().map((b) => (
              <li key={b.key} className="flex items-center gap-3 rounded-lg bg-slate-50 px-3 py-2 text-sm">
                <span className={`h-3 w-3 rounded-sm ${BUCKET_BG[b.key]}`} />
                <span className="flex-1 text-slate-700">{b.label}</span>
                <span className="font-semibold text-slate-900">{usd(b.dollars)}</span>
                <span className="w-10 text-right text-xs text-slate-500">{pct(b.share)}</span>
              </li>
            ))}
          </ul>
          <p className="text-xs leading-5 text-slate-500">
            Crude: ${wti} ÷ {GALLONS_PER_BARREL} = {usd(crudePerGallon)}/gal. Taxes: ${FEDERAL_GAS_TAX.toFixed(3)}{' '}
            federal + {usd(stateTax)} state. Every $10/bbl ≈ {usd(10 / GALLONS_PER_BARREL)}/gal at the pump.
          </p>
        </div>
      </div>
    </div>
  )
}
