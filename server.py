"""FastAPI backend for the LangGraph RAG agent.

Run with:
    uv run uvicorn server:app --reload --port 8000
"""

import json
import os
import uuid
from typing import Any

os.environ["KMP_DUPLICATE_LIB_OK"] = "TRUE"

from fastapi import FastAPI, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from langchain_core.messages import AIMessage, AnyMessage, HumanMessage, ToolMessage
from pydantic import BaseModel

from app import agent, tools

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
INDEX_DIR = os.path.join(BASE_DIR, "faiss_index")
DOCS_DIR = os.path.join(BASE_DIR, "sample_docs")
DIST_DIR = os.path.join(BASE_DIR, "frontend", "dist")

app = FastAPI(title="RAG LangGraph Agent API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# In-memory conversation store: session_id -> LangChain message list.
_sessions: dict[str, list[AnyMessage]] = {}


class ChatRequest(BaseModel):
    session_id: str | None = None
    message: str


def _sse(event: str, data: Any) -> str:
    return f"event: {event}\ndata: {json.dumps(data)}\n\n"


@app.get("/api/status")
def status() -> dict:
    return {
        "index_loaded": os.path.exists(os.path.join(INDEX_DIR, "index.faiss")),
        "groq_key": bool(os.getenv("GROQ_API_KEY")),
        "google_key": bool(os.getenv("GOOGLE_API_KEY")),
        "model": "openai/gpt-oss-20b",
        "embeddings": "gemini-embedding-001",
    }


@app.get("/api/tools")
def list_tools() -> list[dict]:
    return [{"name": t.name, "description": t.description} for t in tools]


@app.get("/api/documents")
def list_documents() -> list[dict]:
    if not os.path.isdir(DOCS_DIR):
        return []
    out = []
    for name in sorted(os.listdir(DOCS_DIR)):
        if name.endswith(".txt"):
            path = os.path.join(DOCS_DIR, name)
            out.append({"name": name, "size": os.path.getsize(path)})
    return out


@app.post("/api/documents")
async def upload_documents(files: list[UploadFile]) -> dict:
    os.makedirs(DOCS_DIR, exist_ok=True)
    saved = []
    for f in files:
        if not f.filename or not f.filename.endswith(".txt"):
            raise HTTPException(400, f"Only .txt files are accepted: {f.filename}")
        dest = os.path.join(DOCS_DIR, os.path.basename(f.filename))
        with open(dest, "wb") as fh:
            fh.write(await f.read())
        saved.append(os.path.basename(f.filename))
    return {"saved": saved}


@app.post("/api/reindex")
def reindex() -> dict:
    import ingest

    chunks = ingest.load_and_split()
    from langchain_community.vectorstores import FAISS
    from langchain_google_genai import GoogleGenerativeAIEmbeddings

    embeddings = GoogleGenerativeAIEmbeddings(model="models/gemini-embedding-001")
    FAISS.from_documents(chunks, embeddings).save_local(INDEX_DIR)
    return {"chunks": len(chunks)}


@app.delete("/api/sessions/{session_id}")
def clear_session(session_id: str) -> dict:
    _sessions.pop(session_id, None)
    return {"cleared": True}


@app.post("/api/chat")
def chat(req: ChatRequest) -> StreamingResponse:
    session_id = req.session_id or str(uuid.uuid4())
    history = _sessions.setdefault(session_id, [])
    history.append(HumanMessage(content=req.message))

    def generate():
        yield _sse("session", {"session_id": session_id})
        new_messages: list[AnyMessage] = []
        final_text = ""
        llm_calls = 0
        try:
            for update in agent.stream(
                {"messages": history, "llm_calls": 0}, stream_mode="updates"
            ):
                for _node, payload in update.items():
                    msgs = payload.get("messages", [])
                    new_messages.extend(msgs)
                    llm_calls = payload.get("llm_calls", llm_calls)
                    for m in msgs:
                        if isinstance(m, AIMessage):
                            if m.tool_calls:
                                for tc in m.tool_calls:
                                    yield _sse(
                                        "tool_call",
                                        {"id": tc["id"], "name": tc["name"], "args": tc["args"]},
                                    )
                            elif m.content:
                                final_text = (
                                    m.content if isinstance(m.content, str) else str(m.content)
                                )
                        elif isinstance(m, ToolMessage):
                            yield _sse(
                                "tool_result",
                                {"id": m.tool_call_id, "result": str(m.content)},
                            )
            history.extend(new_messages)
            yield _sse("answer", {"content": final_text, "llm_calls": llm_calls})
        except Exception as e:  # noqa: BLE001
            history.pop()  # drop the user message that failed
            yield _sse("error", {"message": str(e)})
        yield _sse("done", {})

    return StreamingResponse(
        generate(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


# Serve the built React app when it exists (production mode).
if os.path.isdir(DIST_DIR):
    app.mount("/", StaticFiles(directory=DIST_DIR, html=True), name="frontend")
