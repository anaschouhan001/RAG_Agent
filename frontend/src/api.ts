import type { DocInfo, Status, ToolInfo } from './types'

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${url}: ${res.status}`)
  return res.json() as Promise<T>
}

export const api = {
  status: () => getJson<Status>('/api/status'),
  tools: () => getJson<ToolInfo[]>('/api/tools'),
  documents: () => getJson<DocInfo[]>('/api/documents'),

  async upload(files: FileList): Promise<void> {
    const form = new FormData()
    Array.from(files).forEach((f) => form.append('files', f))
    const res = await fetch('/api/documents', { method: 'POST', body: form })
    if (!res.ok) throw new Error(await res.text())
  },

  async reindex(): Promise<number> {
    const res = await fetch('/api/reindex', { method: 'POST' })
    if (!res.ok) throw new Error(await res.text())
    return ((await res.json()) as { chunks: number }).chunks
  },

  async clearSession(sessionId: string): Promise<void> {
    await fetch(`/api/sessions/${sessionId}`, { method: 'DELETE' })
  },
}

export type ChatEvent =
  | { event: 'session'; data: { session_id: string } }
  | { event: 'tool_call'; data: { id: string; name: string; args: Record<string, unknown> } }
  | { event: 'tool_result'; data: { id: string; result: string } }
  | { event: 'answer'; data: { content: string; llm_calls: number } }
  | { event: 'error'; data: { message: string } }
  | { event: 'done'; data: Record<string, never> }

/** POST /api/chat and yield parsed server-sent events as they arrive. */
export async function* streamChat(
  message: string,
  sessionId: string | null,
): AsyncGenerator<ChatEvent> {
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, session_id: sessionId }),
  })
  if (!res.ok || !res.body) throw new Error(`Chat request failed: ${res.status}`)

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })

    let sep: number
    while ((sep = buffer.indexOf('\n\n')) !== -1) {
      const block = buffer.slice(0, sep)
      buffer = buffer.slice(sep + 2)
      let event = 'message'
      let data = ''
      for (const line of block.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim()
        else if (line.startsWith('data:')) data += line.slice(5).trim()
      }
      if (data) yield { event, data: JSON.parse(data) } as ChatEvent
    }
  }
}
