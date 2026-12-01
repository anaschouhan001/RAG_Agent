import { useRef, useState } from 'react'
import { api } from '../api'
import type { DocInfo, Status, ToolInfo } from '../types'
import { DocumentIcon, RefreshIcon, TrashIcon, UploadIcon, WrenchIcon } from './Icons'

interface Props {
  status: Status | null
  tools: ToolInfo[]
  docs: DocInfo[]
  llmCalls: number
  onDocsChanged: () => void
  onClearChat: () => void
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

function StatusRow({ label, ok, value }: { label: string; ok?: boolean; value?: string }) {
  return (
    <div className="status-row">
      <span className="status-label">{label}</span>
      {value !== undefined ? (
        <span className="status-value mono">{value}</span>
      ) : (
        <span className={`badge ${ok ? 'badge-ok' : 'badge-err'}`}>{ok ? 'Ready' : 'Missing'}</span>
      )}
    </div>
  )
}

export function Sidebar({ status, tools, docs, llmCalls, onDocsChanged, onClearChat }: Props) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const upload = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    setBusy('Uploading')
    setNotice(null)
    try {
      await api.upload(files)
      setBusy('Rebuilding index')
      const chunks = await api.reindex()
      setNotice(`Index rebuilt with ${chunks} chunks.`)
      onDocsChanged()
    } catch (e) {
      setNotice(`Failed: ${(e as Error).message}`)
    } finally {
      setBusy(null)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const reindex = async () => {
    setBusy('Rebuilding index')
    setNotice(null)
    try {
      const chunks = await api.reindex()
      setNotice(`Index rebuilt with ${chunks} chunks.`)
      onDocsChanged()
    } catch (e) {
      setNotice(`Failed: ${(e as Error).message}`)
    } finally {
      setBusy(null)
    }
  }

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <div className="brand-mark" />
        <div>
          <div className="brand-title">RAG Agent Console</div>
          <div className="brand-sub">LangGraph / Groq / FAISS</div>
        </div>
      </div>

      <section className="sidebar-section">
        <h2>System</h2>
        {status ? (
          <>
            <StatusRow label="Vector index" ok={status.index_loaded} />
            <StatusRow label="Groq API key" ok={status.groq_key} />
            <StatusRow label="Google API key" ok={status.google_key} />
            <StatusRow label="Model" value={status.model} />
            <StatusRow label="Embeddings" value={status.embeddings} />
            <StatusRow label="LLM calls" value={String(llmCalls)} />
          </>
        ) : (
          <div className="muted">Connecting to backend...</div>
        )}
      </section>

      <section className="sidebar-section">
        <h2>Tools</h2>
        <ul className="plain-list">
          {tools.map((t) => (
            <li key={t.name} className="tool-row" title={t.description}>
              <WrenchIcon className="row-icon" />
              <span className="mono">{t.name}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="sidebar-section">
        <h2>Knowledge base</h2>
        <ul className="plain-list">
          {docs.length === 0 && <li className="muted">No documents indexed.</li>}
          {docs.map((d) => (
            <li key={d.name} className="doc-row">
              <DocumentIcon className="row-icon" />
              <span className="doc-name">{d.name}</span>
              <span className="doc-size">{formatBytes(d.size)}</span>
            </li>
          ))}
        </ul>
        <input
          ref={fileRef}
          type="file"
          accept=".txt"
          multiple
          hidden
          onChange={(e) => upload(e.target.files)}
        />
        <div className="button-row">
          <button className="btn" disabled={busy !== null} onClick={() => fileRef.current?.click()}>
            <UploadIcon /> Upload
          </button>
          <button className="btn" disabled={busy !== null} onClick={reindex}>
            <RefreshIcon /> Reindex
          </button>
        </div>
        {busy && <div className="muted small">{busy}...</div>}
        {notice && <div className="muted small">{notice}</div>}
      </section>

      <div className="sidebar-footer">
        <button className="btn btn-block" onClick={onClearChat}>
          <TrashIcon /> Clear conversation
        </button>
      </div>
    </aside>
  )
}
