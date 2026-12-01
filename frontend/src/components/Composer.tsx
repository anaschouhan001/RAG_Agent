import { useRef, useState, type KeyboardEvent } from 'react'
import { SendIcon } from './Icons'

interface Props {
  disabled: boolean
  onSend: (text: string) => void
}

export function Composer({ disabled, onSend }: Props) {
  const [text, setText] = useState('')
  const ref = useRef<HTMLTextAreaElement>(null)

  const submit = () => {
    const trimmed = text.trim()
    if (!trimmed || disabled) return
    onSend(trimmed)
    setText('')
    if (ref.current) ref.current.style.height = 'auto'
  }

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      submit()
    }
  }

  const autosize = () => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 200) + 'px'
  }

  return (
    <div className="composer">
      <textarea
        ref={ref}
        rows={1}
        value={text}
        placeholder="Ask about the knowledge base or request a calculation"
        onChange={(e) => {
          setText(e.target.value)
          autosize()
        }}
        onKeyDown={onKey}
        disabled={disabled}
      />
      <button
        className="btn btn-primary composer-send"
        onClick={submit}
        disabled={disabled || !text.trim()}
        aria-label="Send message"
      >
        <SendIcon />
      </button>
      <div className="composer-hint">Enter to send. Shift+Enter for a new line.</div>
    </div>
  )
}
