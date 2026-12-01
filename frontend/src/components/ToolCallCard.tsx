import { useState } from 'react'
import type { ToolCall } from '../types'
import { ChevronIcon, WrenchIcon } from './Icons'

function formatArgs(args: Record<string, unknown>): string {
  return Object.entries(args)
    .map(([k, v]) => `${k}=${JSON.stringify(v)}`)
    .join(', ')
}

export function ToolCallCard({ call }: { call: ToolCall }) {
  const [open, setOpen] = useState(false)
  const running = call.result === undefined

  return (
    <div className={`tool-card ${open ? 'open' : ''}`} data-tool={call.name}>
      <button className="tool-card-header" onClick={() => setOpen((o) => !o)}>
        <ChevronIcon className="tool-chevron" />
        <WrenchIcon className="tool-icon" />
        <span className="tool-name">{call.name}</span>
        <span className="tool-args">({formatArgs(call.args)})</span>
        <span className={`tool-status ${running ? 'running' : 'done'}`}>
          {running ? 'Running' : 'Completed'}
        </span>
      </button>
      {open && (
        <pre className="tool-result">{running ? 'Waiting for result...' : call.result}</pre>
      )}
    </div>
  )
}
