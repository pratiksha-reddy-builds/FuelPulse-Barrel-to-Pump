import type { AskEvent } from '../types/ask'

// POST /api/ask streams server-sent events; EventSource only supports GET, so read the body directly.
export async function streamAsk(question: string, onEvent: (e: AskEvent) => void, signal: AbortSignal) {
  const res = await fetch('/api/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question }),
    signal,
  })
  if (!res.ok || !res.body) {
    const detail = res.status === 422 ? 'Please ask a question of 3 to 500 characters.' : `The server returned ${res.status}.`
    onEvent({ type: 'error', data: { message: detail } })
    return
  }
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    let end
    while ((end = buffer.indexOf('\n\n')) !== -1) {
      const block = buffer.slice(0, end)
      buffer = buffer.slice(end + 2)
      const event = /^event: (.+)$/m.exec(block)?.[1]
      const data = /^data: (.+)$/m.exec(block)?.[1]
      if (event && data) onEvent({ type: event, data: JSON.parse(data) } as AskEvent)
    }
  }
}
