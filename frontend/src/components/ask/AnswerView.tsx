import { useState } from 'react'
import { AlertTriangle, BarChart3, ChevronRight, ExternalLink, FileText, Info } from 'lucide-react'
import { cn } from '../../lib/utils'
import type { AskAnswer, AskCitation, AskStep } from '../../types/ask'

export const STEP_LABELS: Record<string, string> = {
  understand: 'Understanding the question',
  retrieve: 'Searching 31 EIA and FuelPulse documents',
  rerank: 'Ranking the best passages',
  data_lookup: 'Looking up weekly prices',
  generate: 'Writing the answer',
  verify: 'Checking every sentence against its source',
  regenerate: 'Rewriting to fix a problem',
  low_confidence: 'Flagged as low confidence',
  refuse: 'No reliable source found',
}

const CITATION = /\[(D?\d+)\]/g
const fmtDate = (d: string | null) =>
  d ? new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Undated reference page'

/** Answer text with [1] / [D1] markers turned into buttons that open the cited passage. */
function AnswerText({ text, citations, selected, onSelect }: {
  text: string
  citations: AskCitation[]
  selected: string | null
  onSelect: (id: string) => void
}) {
  const [body, asOf] = text.split(/\n*(?=As of:)/)
  const byId = new Map(citations.map((c) => [c.id, c]))
  return (
    <div className="space-y-3 text-sm leading-6 text-slate-700">
      {body.split(/\n{2,}/).filter(Boolean).map((para, i) => (
        <p key={i}>
          {para.split(CITATION).map((part, j) => {
            if (j % 2 === 0) return part
            const c = byId.get(part)
            if (!c) return null
            return (
              <button
                key={j}
                type="button"
                onClick={() => onSelect(part)}
                title={c.kind === 'data' ? 'FuelPulse weekly price data' : c.title}
                aria-label={`Source ${part}: ${c.title}`}
                className={cn(
                  'mx-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded px-1 align-[1px] font-mono text-[10px] font-semibold transition-colors',
                  c.kind === 'data' ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100' : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100',
                  selected === part && 'ring-2 ring-indigo-400',
                )}
              >
                {part}
              </button>
            )
          })}
        </p>
      ))}
      {asOf && <p className="text-xs text-slate-400">{asOf.trim()}</p>}
    </div>
  )
}

function SourceDetail({ c }: { c: AskCitation }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-5">
      <div className="mb-1 flex items-start justify-between gap-2">
        <span className="font-semibold text-slate-900">
          [{c.id}] {c.kind === 'data' ? 'FuelPulse weekly price data' : c.title}
        </span>
        {c.url && (
          <a href={c.url} target="_blank" rel="noreferrer" className="inline-flex shrink-0 items-center gap-1 text-indigo-600 hover:underline">
            Open <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>
      {c.kind === 'document' && (
        <div className="mb-1.5 text-slate-500">
          {c.section} · {fmtDate(c.published)}
        </div>
      )}
      <p className="whitespace-pre-line text-slate-600">{c.text}</p>
    </div>
  )
}

export function StepList({ steps, running }: { steps: AskStep[]; running: boolean }) {
  return (
    <ol className="space-y-1.5" aria-live="polite">
      {steps.map((s, i) => (
        <li key={i} className="flex items-center gap-2 text-xs text-slate-500">
          <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', s.step === 'refuse' || s.step === 'low_confidence' ? 'bg-amber-500' : 'bg-indigo-500')} />
          <span className="flex-1">{STEP_LABELS[s.step] ?? s.step}</span>
          <span className="font-mono text-[10px] text-slate-400">{(s.ms / 1000).toFixed(1)} s</span>
        </li>
      ))}
      {running && (
        <li className="flex items-center gap-2 text-xs text-slate-400">
          <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-slate-300" />
          Working…
        </li>
      )}
    </ol>
  )
}

export default function AnswerView({ answer, onAsk }: { answer: AskAnswer; onAsk: (q: string) => void }) {
  const [selected, setSelected] = useState<string | null>(null)
  const selectedCitation = answer.citations.find((c) => c.id === selected)
  const docs = answer.citations.filter((c) => c.kind === 'document')
  const data = answer.citations.filter((c) => c.kind === 'data')

  if (answer.refused) {
    return (
      <div className="space-y-3">
        <div className="flex gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm leading-6 text-slate-600">
          <Info className="mt-1 h-4 w-4 shrink-0 text-slate-400" />
          <p>{answer.answer}</p>
        </div>
        {answer.suggestions.length > 0 && (
          <div>
            <div className="eyebrow mb-1.5">Try one of these</div>
            <div className="flex flex-wrap gap-1.5">
              {answer.suggestions.map((s) => (
                <button key={s} type="button" onClick={() => onAsk(s)} className="chip chip-off text-left">
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        <Trace answer={answer} />
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {answer.low_confidence && (
        <div className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs leading-5 text-amber-800">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            <b>Low confidence.</b> This answer failed an automatic check twice (a sentence without a source, or a number not
            found in the sources). Check the cited passages before relying on it.
          </span>
        </div>
      )}
      <AnswerText text={answer.answer} citations={answer.citations} selected={selected} onSelect={(id) => setSelected(selected === id ? null : id)} />
      {selectedCitation && <SourceDetail c={selectedCitation} />}

      {answer.citations.length > 0 && (
        <div className="border-t border-slate-100 pt-3">
          <div className="eyebrow mb-1.5">Sources</div>
          <ul className="space-y-1">
            {[...docs, ...data].map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => setSelected(selected === c.id ? null : c.id)}
                  className="flex w-full items-start gap-2 rounded-md px-1.5 py-1 text-left text-xs text-slate-600 hover:bg-slate-50"
                >
                  {c.kind === 'data' ? (
                    <BarChart3 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  ) : (
                    <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-500" />
                  )}
                  <span className="font-mono text-[10px] text-slate-400">[{c.id}]</span>
                  <span className="flex-1">
                    {c.kind === 'data' ? 'FuelPulse weekly price data (EIA)' : c.title}
                    {c.kind === 'document' && <span className="text-slate-400"> · {fmtDate(c.published)}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <Trace answer={answer} />
    </div>
  )
}

function Trace({ answer }: { answer: AskAnswer }) {
  return (
    <details className="group rounded-lg border border-slate-200/80 text-xs">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 px-3 py-2 text-slate-500 hover:text-slate-700">
        <ChevronRight className="h-3.5 w-3.5 transition-transform group-open:rotate-90" />
        How I answered · {(answer.latency_ms / 1000).toFixed(1)} s
      </summary>
      <div className="space-y-2 border-t border-slate-100 px-3 py-2.5">
        <ol className="space-y-1.5">
          {answer.trace.map((s, i) => (
            <li key={i} className="grid grid-cols-[1fr_auto] gap-x-2 text-slate-600">
              <span className="font-medium text-slate-700">{STEP_LABELS[s.step] ?? s.step}</span>
              <span className="font-mono text-[10px] text-slate-400">{(s.ms / 1000).toFixed(1)} s</span>
              <span className="col-span-2 text-slate-500">{s.summary}</span>
            </li>
          ))}
        </ol>
        {answer.claim_notes.length > 0 && (
          <div className="rounded-md bg-slate-50 p-2 text-slate-500">
            <span className="font-medium text-slate-600">Second-opinion check flagged</span> (advisory, the exact citation and
            number checks passed):
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {answer.claim_notes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </details>
  )
}
