import { useState, type ReactNode } from 'react'
import { ArrowRight, CloudLightning, Droplets, Factory, Feather, Landmark, Layers, LineChart, MapPin, Route, Search, Sun, Truck } from 'lucide-react'
import { api } from '../api/client'
import { useAsync } from '../hooks/useAsync'
import BuildAGallonWidget from '../components/BuildAGallonWidget'
import CrackSpreadCalculator from '../components/docs/CrackSpreadCalculator'
import SeasonalityTimeline from '../components/docs/SeasonalityTimeline'
import { PADD_INFO } from '../components/home/PaddOverviewMap'
import Segmented from '../components/Segmented'
import Term from '../components/Term'
import { Card, CardContent, CardHeader } from '../components/ui/card'
import { GLOSSARY } from '../lib/glossary'
import PageHeader from '../components/layout/PageHeader'
import type { ViewKey } from '../components/layout/Sidebar'
import type { AnatomyRow, PaddCode } from '../types/fuel'

const SECTIONS = [
  { id: 'journey', label: 'Journey of a gallon' },
  { id: 'regions', label: 'Why regions differ' },
  { id: 'drivers', label: 'Why prices move' },
  { id: 'reading', label: 'Reading this app' },
  { id: 'glossary', label: 'Glossary' },
  { id: 'method', label: 'Data & methodology' },
]

const c = (n: number) => (Math.abs(n) >= 1 ? `$${n.toFixed(2)}` : `${Math.round(n * 100)}¢`)
const fmtMonth = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
const fmtShortMonth = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', year: 'numeric' })

// Why each PADD sits where it does in the price ranking, in one phrase.
const REGION_REASON: Record<PaddCode, string> = {
  R30: 'Refineries next door',
  R20: 'Large local refineries',
  R1Z: 'Piped in from the Gulf',
  R40: 'Few refineries, thin supply',
  R1X: 'No refineries; shipped in',
  R1Y: 'Pipeline end-point, higher state taxes',
  R50: 'Isolated market, special blend, high taxes',
}

function Section({ id, eyebrow, title, intro, children }: { id: string; eyebrow: string; title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 space-y-5">
      <div>
        <div className="text-xs font-medium text-indigo-600">{eyebrow}</div>
        <h2 className="mt-1 text-xl font-semibold tracking-tight text-slate-900">{title}</h2>
        {intro && <p className="mt-2 max-w-prose text-sm leading-6 text-slate-600">{intro}</p>}
      </div>
      {children}
    </section>
  )
}

function Journey({ row }: { row: AnatomyRow }) {
  const steps = [
    { key: 'crude', icon: Droplets, title: 'Crude oil', value: row.crude, color: 'bg-bucket-crude',
      body: <>Pumped from the ground and priced per <Term k="barrel">barrel</Term>. Divide by 42 to get the cost per gallon.</> },
    { key: 'refining', icon: Factory, title: 'Refining', value: row.refining, color: 'bg-bucket-refining',
      body: <>A refinery splits crude into gasoline and diesel. Its cut is the <Term k="refining">refining margin</Term>.</> },
    { key: 'distribution', icon: Truck, title: 'Distribution', value: row.distribution, color: 'bg-bucket-distribution',
      body: <>Pipelines, <Term k="terminal">terminals</Term>, the truck from the <Term k="rack">rack</Term>, and the station’s own margin.</> },
    { key: 'taxes', icon: Landmark, title: 'Taxes', value: row.taxes, color: 'bg-bucket-taxes',
      body: <>Fixed cents per gallon: 18.4¢ federal <Term k="excise">excise</Term> plus a state tax.</> },
  ]
  const total = steps.reduce((s, x) => s + Math.max(0, x.value), 0)

  return (
    <Card>
      <CardContent className="p-6">
        <div className="grid gap-4 md:grid-cols-[repeat(4,1fr)_auto]">
          {steps.map(({ key, icon: Icon, title, value, color, body }, i) => (
            <div key={key} className="relative rounded-xl border border-slate-200/80 p-4">
              <div className="flex items-center justify-between">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-50 ring-1 ring-slate-200/80">
                  <Icon className="h-4 w-4 text-slate-600" />
                </div>
                <span className="text-xs text-slate-400">Step {i + 1}</span>
              </div>
              <div className="mt-4 flex items-baseline justify-between">
                <span className="text-sm font-medium text-slate-900">{title}</span>
                <span className="text-lg font-semibold text-slate-900">+{c(value)}</span>
              </div>
              <div className={`mt-2 h-1 rounded-full ${color}`} />
              <p className="mt-3 text-xs leading-5 text-slate-500">{body}</p>
            </div>
          ))}
          <div className="flex flex-col items-center justify-center rounded-xl bg-indigo-600 px-6 py-4 text-white">
            <span className="text-xs text-indigo-100">At the pump</span>
            <span className="mt-1 text-3xl font-semibold tracking-tight">${row.retail.toFixed(2)}</span>
            <span className="text-xs text-indigo-100">per gallon</span>
          </div>
        </div>

        <div className="mt-6 flex h-3 overflow-hidden rounded-full">
          {steps.map((s) => (
            <div key={s.key} className={s.color} style={{ width: `${(Math.max(0, s.value) / total) * 100}%` }} />
          ))}
        </div>
        <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-slate-500">
          {steps.map((s) => (
            <span key={s.key}>{s.title} {Math.round((Math.max(0, s.value) / total) * 100)}%</span>
          ))}
        </div>
        <p className="mt-4 text-xs text-slate-500">
          U.S. average regular gasoline, {fmtMonth(row.month)}, from EIA retail and spot prices and WTI crude. See it month by month and by region in Pump Anatomy.
        </p>
      </CardContent>
    </Card>
  )
}

function Regions() {
  const padds = useAsync(() => api.padds(), [])
  const regional = (padds.data ?? []).filter((p) => p.region_code !== 'NUS').sort((a, b) => a.regular_gas - b.regular_gas)
  const low = regional[0]?.regular_gas ?? 0
  const reasons = [
    { icon: Factory, title: 'Distance from refineries', body: 'Over half of U.S. refining sits on the Gulf Coast. Every pipeline mile, barge or tanker between a refinery and a station adds cost.' },
    { icon: Landmark, title: 'State taxes', body: 'State fuel taxes range from under 20¢ to over 60¢ a gallon. Because they’re fixed per gallon, they move a region’s price up or down by the same amount every week.' },
    { icon: MapPin, title: 'Special blends & isolation', body: <>California requires its own <Term k="carb">CARB gasoline</Term> and has no pipeline link to the Gulf, so a single refinery outage can spike West Coast prices.</> },
  ]
  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <div className="space-y-4 lg:col-span-2">
        {reasons.map(({ icon: Icon, title, body }) => (
          <Card key={title}>
            <CardContent className="flex gap-4">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50">
                <Icon className="h-4 w-4 text-indigo-600" />
              </div>
              <div>
                <div className="text-sm font-medium text-slate-900">{title}</div>
                <p className="mt-1 text-sm leading-6 text-slate-500">{body}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      <Card className="lg:col-span-3">
        <CardHeader title="This week, cheapest to priciest" description="Regular gasoline by PADD region and the main reason for its position" />
        <CardContent>
          {regional.length ? (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  <th className="pb-2 font-medium">Region</th>
                  <th className="pb-2 text-right font-medium">Regular</th>
                  <th className="pb-2 text-right font-medium">vs cheapest</th>
                  <th className="hidden pb-2 pl-6 font-medium sm:table-cell">Why</th>
                </tr>
              </thead>
              <tbody>
                {regional.map((p) => {
                  const code = p.region_code as PaddCode
                  return (
                    <tr key={code} className="border-b border-slate-100 last:border-0">
                      <td className="py-3">
                        <div className="text-slate-900">{PADD_INFO[code].short}</div>
                        <div className="text-xs text-slate-400">{PADD_INFO[code].padd}</div>
                      </td>
                      <td className="py-3 text-right font-medium text-slate-900">${p.regular_gas.toFixed(3)}</td>
                      <td className="py-3 text-right text-slate-500">{p.regular_gas === low ? '—' : `+${((p.regular_gas - low) * 100).toFixed(0)}¢`}</td>
                      <td className="hidden py-3 pl-6 text-slate-600 sm:table-cell">{REGION_REASON[code]}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          ) : (
            <div className="h-72 animate-pulse rounded-lg bg-slate-100/60" />
          )}
        </CardContent>
      </Card>
    </div>
  )
}

type Widget = 'gallon' | 'crack' | 'season'
const WIDGETS: { value: Widget; label: string; description: string }[] = [
  { value: 'gallon', label: 'Build a gallon', description: 'Move the crude price and the state tax, and watch the price of a gallon rebuild itself.' },
  { value: 'crack', label: 'Crack spread', description: 'Set crude and wholesale fuel prices to see what a refiner earns on 3 barrels of crude.' },
  { value: 'season', label: 'Seasonality', description: 'Summer gasoline costs more to make. Click a month to see what happens in the fuel calendar.' },
]

function Drivers({ crudeShare }: { crudeShare: number | null }) {
  const [widget, setWidget] = useState<Widget>('gallon')
  const drivers = [
    { icon: Droplets, title: 'Crude oil', body: `The biggest single input${crudeShare != null ? `, about ${crudeShare}% of a gallon right now` : ''}. Every $10 change in a barrel is roughly 24¢ a gallon at the pump.` },
    { icon: Sun, title: 'The seasons', body: <>Summer gasoline has a lower <Term k="rvp">RVP</Term> and costs more to make, and people drive more. Prices usually climb in spring and ease in autumn.</> },
    { icon: CloudLightning, title: 'Outages & storms', body: 'A hurricane on the Gulf Coast or a refinery fire in California cuts supply suddenly. Prices jump in the affected region and everywhere it ships to.' },
    { icon: Feather, title: 'Rockets & feathers', body: <>Stations tend to raise prices fast and cut them slowly. Market Explorer tests whether the data shows this <Term k="rockets">pattern</Term>.</> },
  ]
  const active = WIDGETS.find((w) => w.value === widget)!
  return (
    <div className="space-y-6">
      <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
        {drivers.map(({ icon: Icon, title, body }) => (
          <Card key={title}>
            <CardContent>
              <Icon className="h-5 w-5 text-indigo-600" />
              <div className="mt-3 text-sm font-medium text-slate-900">{title}</div>
              <p className="mt-1 text-sm leading-6 text-slate-500">{body}</p>
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader title="Try it yourself" description={active.description}
          actions={<Segmented value={widget} onChange={setWidget} options={WIDGETS.map(({ value, label }) => ({ value, label }))} />} />
        <CardContent className="p-6">
          {widget === 'gallon' && <BuildAGallonWidget bare />}
          {widget === 'crack' && <div className="max-w-3xl"><CrackSpreadCalculator /></div>}
          {widget === 'season' && <div className="max-w-4xl"><SeasonalityTimeline /></div>}
        </CardContent>
      </Card>
    </div>
  )
}

function Reading({ onNavigate, anatomy }: { onNavigate: (v: ViewKey) => void; anatomy: AnatomyRow[] | null }) {
  const ts = useAsync(() => api.timeseries({ regions: ['NUS'], grade: 'regular', crude_lag_weeks: 0, focus_region: 'NUS' }), [])
  const trip = useAsync(
    () => api.tripCost({
      legs: [{ region_code: 'R1X', miles: 150, label: 'Boston → Hartford' }, { region_code: 'NUS', miles: 1100, label: 'Hartford → Memphis' }, { region_code: 'R30', miles: 655, label: 'Memphis → Austin' }],
      mpg: 6.5, fuel_grade: 'diesel', compare_date: '2022-06-13',
    }),
    [],
  )
  const negative = (anatomy ?? []).filter((r) => r.region_code === 'R30' && r.distribution < 0)
  const worst = [...negative].sort((a, b) => a.distribution - b.distribution)[0]
  const stats = ts.data?.stats

  const cards = [
    {
      key: 'explorer' as ViewKey, icon: LineChart, title: 'Market Explorer',
      question: 'How do pump prices track crude oil, and how fast?',
      look: 'The gap between a region’s line and the dashed crude line, and the lag slider.',
      finding: stats?.levels_r != null && stats.changes_r != null
        ? `Since 2021, U.S. regular and crude price levels correlate at r = ${stats.levels_r.toFixed(2)}, but week-to-week changes only at r = ${stats.changes_r.toFixed(2)}. Crude sets the level; it doesn’t explain every weekly move.`
        : null,
    },
    {
      key: 'anatomy' as ViewKey, icon: Layers, title: 'Pump Anatomy',
      question: 'Where does each dollar of a gallon go?',
      look: 'The stacked bars for each region and how the shares shift when crude spikes.',
      finding: anatomy
        ? negative.length
          ? `On the Gulf Coast, the distribution & station slice went negative in ${negative.length} month${negative.length > 1 ? 's' : ''} (worst: ${fmtShortMonth(worst.month)}, ${c(worst.distribution)}). Wholesale prices rose faster than pump prices, so stations briefly sold below cost.`
          : 'Every region kept a positive distribution & station margin across the period.'
        : null,
    },
    {
      key: 'trip' as ViewKey, icon: Route, title: 'Trip & Fleet Lab',
      question: 'What does a real route cost to fuel, and when was it worst?',
      look: 'The leg table, and the history chart below it.',
      finding: trip.data?.compare
        ? `Fuelling a semi from Boston to Austin costs $${trip.data.current.totals.cost.toFixed(0)} today, against $${trip.data.compare.totals.cost.toFixed(0)} at the June 2022 diesel peak.`
        : null,
    },
  ]

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      {cards.map(({ key, icon: Icon, title, question, look, finding }) => (
        <Card key={key} className="flex flex-col">
          <CardContent className="flex flex-1 flex-col">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
                <Icon className="h-4 w-4" />
              </div>
              <span className="font-medium text-slate-900">{title}</span>
            </div>
            <dl className="mt-4 flex-1 space-y-3 text-sm">
              <div>
                <dt className="text-xs font-medium text-slate-400">Answers</dt>
                <dd className="mt-0.5 text-slate-700">{question}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-400">Look at first</dt>
                <dd className="mt-0.5 text-slate-700">{look}</dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <dt className="text-xs font-medium text-indigo-600">From the data</dt>
                <dd className="mt-1 leading-6 text-slate-700">{finding ?? <span className="block h-12 animate-pulse rounded bg-slate-200/60" />}</dd>
              </div>
            </dl>
            <button onClick={() => onNavigate(key)} className="group mt-4 flex items-center gap-1 text-sm font-medium text-indigo-600">
              Open {title} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </button>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

function Glossary() {
  const [q, setQ] = useState('')
  const needle = q.trim().toLowerCase()
  const rows = GLOSSARY.filter((g) => !needle || g.term.toLowerCase().includes(needle) || g.body.toLowerCase().includes(needle))
  return (
    <Card>
      <CardContent className="p-6">
        <div className="relative max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search terms…"
            className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-indigo-300 focus:ring-2 focus:ring-indigo-100" />
        </div>
        <dl className="mt-6 grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((g) => (
            <div key={g.key}>
              <dt className="text-sm font-medium text-slate-900">{g.term}</dt>
              <dd className="mt-1 text-sm leading-6 text-slate-500">{g.body}</dd>
            </div>
          ))}
          {!rows.length && <p className="text-sm text-slate-500">No terms match “{q}”.</p>}
        </dl>
      </CardContent>
    </Card>
  )
}

const SOURCES = [
  { data: 'Retail gasoline & diesel, all PADD regions', source: 'EIA Gasoline & Diesel Fuel Update', freq: 'Weekly (Mondays)' },
  { data: 'Wholesale spot: NY Harbor, Gulf Coast, Los Angeles', source: 'EIA spot prices', freq: 'Weekly' },
  { data: 'WTI and Brent crude', source: 'EIA spot prices', freq: 'Daily, averaged to the prior 7 days' },
  { data: 'State fuel taxes', source: 'Approximate 2025 rates, population-weighted by region', freq: 'Static reference' },
]

const CAVEATS = [
  'A frozen snapshot from January 2021 to December 2026, not a live feed.',
  'Refining margin is the spot price minus crude, a proxy rather than refiners’ reported margins.',
  'Distribution & station is what’s left after crude, refining and taxes, so it absorbs any error in the other three.',
  'State taxes are approximate, held constant over time, and exclude sales taxes.',
  'New England and the West Coast price crude off Brent and Alaska North Slope more than WTI; Pump Anatomy lets you switch to Brent.',
  'Pump Anatomy and Trip & Fleet Lab cover New England, Gulf Coast, West Coast and the U.S. average, the regions with matching wholesale data.',
]

export default function Fuel101Page({ onNavigate }: { onNavigate: (v: ViewKey) => void }) {
  const anatomy = useAsync(() => api.anatomy('gas', 'wti'), [])
  const latestUs = [...(anatomy.data ?? [])].reverse().find((r) => r.region_code === 'NUS')
  const crudeShare = latestUs ? Math.round((latestUs.crude / latestUs.retail) * 100) : null

  return (
    <div className="space-y-12">
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-indigo-50/80 via-white to-white p-6 lg:p-8">
          <PageHeader view="learn" title="Fuel pricing, explained in five minutes"
            description={<>
              No background in energy needed. This page follows a gallon from the oil field to your tank, explains why prices differ
              by region and move week to week, and shows how to read each part of FuelPulse. Underlined terms like{' '}
              <Term k="rack">rack price</Term> show a definition when you hover over them.
            </>}>
          <div className="mt-5 flex flex-wrap gap-2">
            {SECTIONS.map((s, i) => (
              <button key={s.id} onClick={() => document.getElementById(s.id)?.scrollIntoView({ behavior: 'smooth' })}
                className="flex items-center gap-2 rounded-full border border-slate-200/80 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-indigo-200 hover:text-indigo-700">
                <span className="text-slate-400">{i + 1}</span>
                {s.label}
              </button>
            ))}
          </div>
          </PageHeader>
        </div>
      </Card>

      <Section id="journey" eyebrow="1 · The basics" title="The journey of a gallon"
        intro="Every gallon of gasoline passes through four stages, and each one adds to the price. Here’s what each added for the average U.S. gallon of regular this month.">
        {latestUs ? <Journey row={latestUs} /> : <Card className="h-80 animate-pulse bg-slate-100/60" />}
      </Section>

      <Section id="regions" eyebrow="2 · Geography" title="Why prices differ by region"
        intro={<>EIA splits the country into seven <Term k="padd">PADD</Term> regions. The same gallon can cost over $1.50 more on the West Coast than on the Gulf Coast, for three main reasons.</>}>
        <Regions />
      </Section>

      <Section id="drivers" eyebrow="3 · Movement" title="Why prices move"
        intro="Four forces explain most week-to-week and season-to-season changes in what you pay.">
        <Drivers crudeShare={crudeShare} />
      </Section>

      <Section id="reading" eyebrow="4 · Using FuelPulse" title="How to read this app"
        intro="Each tool answers one question. Start with the question you care about; the finding on each card is computed from the same data the tool uses.">
        <Reading onNavigate={onNavigate} anatomy={anatomy.data} />
      </Section>

      <Section id="glossary" eyebrow="5 · Reference" title="Glossary">
        <Glossary />
      </Section>

      <Section id="method" eyebrow="6 · Trust" title="Data & methodology"
        intro="Where every number comes from, and the simplifications worth knowing before you draw conclusions.">
        <div className="grid gap-6 lg:grid-cols-5">
          <Card className="lg:col-span-3">
            <CardHeader title="Sources" />
            <CardContent className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                    <th className="pb-2 font-medium">Data</th>
                    <th className="pb-2 font-medium">Source</th>
                    <th className="pb-2 font-medium">Frequency</th>
                  </tr>
                </thead>
                <tbody>
                  {SOURCES.map((s) => (
                    <tr key={s.data} className="border-b border-slate-100 last:border-0">
                      <td className="py-2.5 pr-4 font-medium text-slate-900">{s.data}</td>
                      <td className="py-2.5 pr-4 text-slate-600">{s.source}</td>
                      <td className="py-2.5 text-slate-500">{s.freq}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
          <Card className="lg:col-span-2">
            <CardHeader title="Simplifications to know" />
            <CardContent>
              <ul className="space-y-2.5 text-sm leading-6 text-slate-600">
                {CAVEATS.map((t) => (
                  <li key={t} className="flex gap-2.5">
                    <span className="mt-2.5 h-1 w-1 shrink-0 rounded-full bg-slate-400" />
                    {t}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      </Section>
    </div>
  )
}
