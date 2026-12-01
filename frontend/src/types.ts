export interface ToolCall {
  id: string
  name: string
  args: Record<string, unknown>
  result?: string
}

export interface ChatTurn {
  id: string
  role: 'user' | 'assistant'
  content: string
  toolCalls: ToolCall[]
  pending?: boolean
  error?: string
}

export interface Status {
  index_loaded: boolean
  groq_key: boolean
  google_key: boolean
  model: string
  embeddings: string
}

export interface ToolInfo {
  name: string
  description: string
}

export interface DocInfo {
  name: string
  size: number
}
