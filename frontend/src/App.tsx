import { useCallback, useEffect, useRef, useState } from 'react'
import { api, streamChat } from './api'
import { Composer } from './components/Composer'
import { Message } from './components/Message'
import { Sidebar } from './components/Sidebar'
import type { ChatTurn, DocInfo, Status, ToolInfo } from './types'

const SUGGESTIONS = [
  'Explain retrieval-augmented generation using the documents',
  'What is the difference between embeddings and transformers?',
  'Calculate 24 multiplied by 15, then divide by 4',
]

let idCounter = 0
const nextId = () => `t${++idCounter}`

export default function App() {
  const [status, setStatus] = useState<Status | null>(null)
  const [tools, setTools] = useState<ToolInfo[]>([])
  const [docs, setDocs] = useState<DocInfo[]>([])
  const [turns, setTurns] = useState<ChatTurn[]>([])
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [llmCalls, setLlmCalls] = useState(0)
  const [busy, setBusy] = useState(false)
  const [backendDown, setBackendDown] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)

  const loadMeta = useCallback(async () => {
    try {
      const [s, t, d] = await Promise.all([api.status(), api.tools(), api.documents()])
      setStatus(s)
      setTools(t)
      setDocs(d)
      setBackendDown(false)
    } catch {
      setBackendDown(true)
    }
  }, [])

  useEffect(() => {
    loadMeta()
  }, [loadMeta])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [turns])

  const updateTurn = (id: string, patch: (t: ChatTurn) => ChatTurn) =>
    setTurns((prev) => prev.map((t) => (t.id === id ? patch(t) : t)))

  const send = async (text: string) => {
    if (busy) return
    const assistantId = nextId()
    setTurns((prev) => [
      ...prev,
      { id: nextId(), role: 'user', content: text, toolCalls: [] },
      { id: assistantId, role: 'assistant', content: '', toolCalls: [], pending: true },
    ])
    setBusy(true)

    try {
      for await (const ev of streamChat(text, sessionId)) {
        switch (ev.event) {
          case 'session':
            setSessionId(ev.data.session_id)
            break
          case 'tool_call':
            updateTurn(assistantId, (t) => ({
              ...t,
              toolCalls: [...t.toolCalls, { id: ev.data.id, name: ev.data.name, args: ev.data.args }],
            }))
            break
          case 'tool_result':
            updateTurn(assistantId, (t) => ({
              ...t,
              toolCalls: t.toolCalls.map((c) =>
                c.id === ev.data.id ? { ...c, result: ev.data.result } : c,
              ),
            }))
            break
          case 'answer':
            setLlmCalls((n) => n + ev.data.llm_calls)
            updateTurn(assistantId, (t) => ({ ...t, content: ev.data.content, pending: false }))
            break
          case 'error':
            updateTurn(assistantId, (t) => ({ ...t, error: ev.data.message, pending: false }))
            break
        }
      }
    } catch (e) {
      updateTurn(assistantId, (t) => ({ ...t, error: (e as Error).message, pending: false }))
    } finally {
      setBusy(false)
    }
  }

  const clearChat = async () => {
    if (sessionId) await api.clearSession(sessionId)
    setSessionId(null)
    setTurns([])
    setLlmCalls(0)
  }

  return (
    <div className="layout">
      <Sidebar
        status={status}
        tools={tools}
        docs={docs}
        llmCalls={llmCalls}
        onDocsChanged={loadMeta}
        onClearChat={clearChat}
      />

      <main className="main">
        <header className="topbar">
          <div>
            <div className="topbar-title">Conversation</div>
            <div className="topbar-sub">
              Tool calls are shown inline so every retrieval and calculation is traceable.
            </div>
          </div>
          {backendDown && <span className="badge badge-err">Backend unreachable</span>}
        </header>

        <div className="chat-scroll" ref={scrollRef}>
          <div className="chat-column">
            {turns.length === 0 ? (
              <div className="empty-state">
                <h1>Ask the knowledge base</h1>
                <p>
                  The agent retrieves relevant passages from the indexed documents and can run
                  arithmetic tools when a calculation is required.
                </p>
                <div className="suggestions">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} className="suggestion" onClick={() => send(s)} disabled={busy}>
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              turns.map((t) => <Message key={t.id} turn={t} />)
            )}
          </div>
        </div>

        <div className="composer-wrap">
          <div className="chat-column">
            <Composer disabled={busy || backendDown} onSend={send} />
          </div>
        </div>
      </main>
    </div>
  )
}
