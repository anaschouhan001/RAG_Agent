# RAG LangGraph Agent

A LangGraph agent that answers questions from a FAISS knowledge base (Gemini embeddings) and runs arithmetic tools, served through a FastAPI backend and a React frontend.

## Setup

1. Put `GROQ_API_KEY` and `GOOGLE_API_KEY` in `.env`.
2. Install Python deps: `uv sync`
3. Install frontend deps: `cd frontend && npm install`
4. Build the vector index from `sample_docs/*.txt`: `uv run python ingest.py`

## Run (development)

Open two terminals from the project root.

```
# Terminal 1: backend API on http://localhost:8000
uv run uvicorn server:app --reload --port 8000

# Terminal 2: React dev server on http://localhost:5173
cd frontend && npm run dev
```

Open http://localhost:5173. The dev server proxies `/api` to the backend.

## Run (single process)

Build the frontend once, then the backend serves it directly.

```
cd frontend && npm run build && cd ..
uv run uvicorn server:app --port 8000
```

Open http://localhost:8000.

## Project layout

- `app.py` - LangGraph agent definition (state, tools, graph)
- `server.py` - FastAPI API: streaming chat, status, tools, document upload, reindex
- `ingest.py` - builds the FAISS index from `sample_docs/`
- `frontend/` - Vite + React + TypeScript UI
