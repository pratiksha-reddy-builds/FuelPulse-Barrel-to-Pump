// Ask FuelPulse (Week 2): shapes of the /api/ask server-sent events.

export interface AskStep {
  step: string // understand | retrieve | rerank | data_lookup | generate | verify | regenerate | low_confidence | refuse
  summary: string
  ms: number
  problems?: string[]
  notes?: string[]
}

export interface AskCitation {
  id: string // "1".."5" for documents, "D1".. for data
  kind: 'document' | 'data'
  text: string
  title: string
  section: string
  url: string
  published: string | null
}

export interface AskAnswer {
  question: string
  answer: string
  citations: AskCitation[]
  refused: boolean
  low_confidence: boolean
  suggestions: string[]
  trace: AskStep[]
  claim_notes: string[]
  latency_ms: number
  mock?: boolean
  mock_source?: string
}

export type AskEvent =
  | { type: 'step'; data: AskStep }
  | { type: 'draft'; data: { answer: string } }
  | { type: 'answer'; data: AskAnswer }
  | { type: 'error'; data: { message: string } }
