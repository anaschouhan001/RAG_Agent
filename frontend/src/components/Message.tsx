import ReactMarkdown from 'react-markdown'
import type { ChatTurn } from '../types'
import { ToolCallCard } from './ToolCallCard'

export function Message({ turn }: { turn: ChatTurn }) {
  const isUser = turn.role === 'user'
  return (
    <div className={`message ${isUser ? 'message-user' : 'message-assistant'}`}>
      <div className={`avatar ${isUser ? 'avatar-user' : 'avatar-assistant'}`}>
        {isUser ? 'U' : 'AI'}
      </div>
      <div className="message-content">
        <div className="message-label">{isUser ? 'You' : 'Assistant'}</div>
        <div className="message-body">
          {turn.toolCalls.length > 0 && (
            <div className="tool-list">
              {turn.toolCalls.map((c) => (
                <ToolCallCard key={c.id} call={c} />
              ))}
            </div>
          )}
          {turn.error ? (
            <div className="message-error">{turn.error}</div>
          ) : turn.pending && !turn.content ? (
            <div className="message-pending">
              <span className="dot" />
              <span className="dot" />
              <span className="dot" />
            </div>
          ) : isUser ? (
            <p>{turn.content}</p>
          ) : (
            <div className="markdown">
              <ReactMarkdown>{turn.content}</ReactMarkdown>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
