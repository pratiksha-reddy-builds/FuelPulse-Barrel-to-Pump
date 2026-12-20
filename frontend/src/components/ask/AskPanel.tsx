import { useEffect, useRef, useState } from 'react'
import { AlertCircle, ArrowUp, MessageSquareText, X } from 'lucide-react'
import { streamAsk } from '../../api/ask'
import { cn } from '../../lib/utils'
import type { AskAnswer, AskStep } from '../../types/ask'
import AnswerView, { StepList } from './AnswerView'

const SUGGESTED = [
  'Why did diesel prices go above $6 in 2022?',
  'Why does New England pay more for gasoline than the Gulf Coast?',
  'Which region had the most expensive diesel in the week of December 7, 2026?',
  'What makes up the price of a gallon of gasoline?',
]

interface Turn {
  question: string
  steps: AskStep[]
  draft?: string
  answer?: AskAnswer
  error?: string
}

export default function AskPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [turns, setTurns] = useState<Turn[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const abortRef = useRef<AbortController | null>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    inputRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  useEffect(() => () => abortRef.current?.abort(), [])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [turns])

  const update = (fn: (t: Turn) => Turn) => setTurns((ts) => [...ts.slice(0, -1), fn(ts[ts.length - 1])])

  const ask = async (q: string) => {
    const question = q.trim()
    if (question.length < 3 || busy) return
    setInput('')
    setBusy(true)
    setTurns((ts) => [...ts, { question, steps: [] }])
    const controller = new AbortController()
    abortRef.current = controller
    try {
      await streamAsk(
        question,
        (e) => {
          if (e.type === 'step') update((t) => ({ ...t, steps: [...t.steps, e.data] }))
          else if (e.type === 'draft') update((t) => ({ ...t, draft: e.data.answer }))
          else if (e.type === 'answer') update((t) => ({ ...t, answer: e.data, draft: undefined }))
          else update((t) => ({ ...t, error: e.data.message }))
        },
        controller.signal,
      )
    } catch {
      if (!controller.signal.aborted) update((t) => ({ ...t, error: 'Could not reach the FuelPulse API. Is the backend running?' }))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {/* Backdrop on small screens, where the panel covers the page */}
      <div
        className={cn('fixed inset-0 z-30 bg-slate-900/20 transition-opacity lg:hidden', open ? 'opacity-100' : 'pointer-events-none opacity-0')}
        onClick={onClose}
        aria-hidden
      />
      <aside
        role="dialog"
        aria-label="Ask FuelPulse"
        aria-hidden={!open}
        className={cn(
          'fixed inset-y-0 right-0 z-40 flex w-full flex-col border-l border-slate-200/80 bg-white shadow-xl shadow-slate-900/10 transition-transform duration-200 sm:w-[440px]',
          open ? 'translate-x-0' : 'pointer-events-none translate-x-full',
        )}
      >
        <header className="flex items-start gap-3 border-b border-slate-200/80 px-5 py-4">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-indigo-600 text-white">
            <MessageSquareText className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold text-slate-900">Ask FuelPulse</h2>
            <p className="text-xs text-slate-500">Answers from 31 EIA and FuelPulse documents and weekly EIA prices, with sources.</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </header>

        <div ref={scrollRef} className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {turns.length === 0 && (
            <div className="space-y-3">
              <p className="text-sm leading-6 text-slate-600">
                Ask why prices moved or how fuel pricing works. Every sentence in the answer links to its source, and I'll say so
                when the documents don't cover something.
              </p>
              <div className="eyebrow">Try asking</div>
              <div className="flex flex-col gap-1.5">
                {SUGGESTED.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => ask(s)}
                    className="rounded-lg border border-slate-200 px-3 py-2 text-left text-sm text-slate-700 hover:border-indigo-200 hover:bg-indigo-50/50"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {turns.map((t, i) => (
            <div key={i} className="space-y-3">
              <div className="ml-8 rounded-xl rounded-tr-sm bg-slate-100 px-3.5 py-2.5 text-sm text-slate-800">{t.question}</div>
              {t.answer?.mock && (
                <div className="text-[11px] text-slate-400">
                  Demo mode: replaying a recorded answer to “{t.answer.mock_source}”.
                </div>
              )}
              {!t.answer && !t.error && <StepList steps={t.steps} running />}
              {t.draft && !t.answer && (
                <div className="rounded-lg border border-dashed border-slate-200 p-3 text-sm leading-6 text-slate-500">
                  <div className="eyebrow mb-1 text-indigo-600">Draft · checking sources…</div>
                  {t.draft.split(/\n*(?=As of:)/)[0]}
                </div>
              )}
              {t.answer && <AnswerView answer={t.answer} onAsk={ask} />}
              {t.error && (
                <div className="flex gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  {t.error}
                </div>
              )}
            </div>
          ))}
        </div>

        <form
          className="border-t border-slate-200/80 p-4"
          onSubmit={(e) => {
            e.preventDefault()
            ask(input)
          }}
        >
          <div className="flex items-end gap-2 rounded-xl border border-slate-200 bg-white p-1.5 focus-within:border-indigo-300 focus-within:ring-2 focus-within:ring-indigo-500/20">
            <textarea
              ref={inputRef}
              rows={1}
              value={input}
              maxLength={500}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  ask(input)
                }
              }}
              placeholder="Ask about U.S. fuel prices…"
              aria-label="Your question"
              className="max-h-32 flex-1 resize-none bg-transparent px-2 py-1.5 text-sm text-slate-800 outline-none placeholder:text-slate-400"
            />
            <button
              type="submit"
              disabled={busy || input.trim().length < 3}
              aria-label="Ask"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-40"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-2 text-[11px] leading-4 text-slate-400">
            Covers U.S. regional prices Jan 2021 – Dec 7, 2026. No forecasts or station prices. Answers can be wrong: check the
            sources.
          </p>
        </form>
      </aside>
    </>
  )
}
