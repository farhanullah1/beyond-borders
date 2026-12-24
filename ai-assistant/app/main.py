"""Beyond Borders AI service (Module 9).

Called only by the Express server, which handles login, rate limits and the student profile.
Endpoints:
  GET  /health            -> status, and which AI model (if any) is switched on
  POST /chat              -> grounded answer + sources
  POST /documents/draft   -> document draft (Module 7)
"""
from __future__ import annotations

import hmac
import logging
from typing import Any, Callable, Literal

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

from .config import Settings, get_settings
from .llm import Assistant, make_assistant
from .prompts import chat_messages, draft_messages, records_only_answer
from .retrieval import Doc, focus_docs, retrieve

log = logging.getLogger("beyond_borders.ai")


class Turn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=4000)


class ChatRequest(BaseModel):
    message: str = Field(min_length=2, max_length=1000)
    history: list[Turn] = Field(default_factory=list, max_length=20)
    profile_facts: list[str] = Field(default_factory=list, max_length=12)


class Source(BaseModel):
    title: str
    link: str
    source_url: str | None
    verified: bool


class ChatReply(BaseModel):
    answer: str
    sources: list[Source]
    used_ai: bool


class DraftRequest(BaseModel):
    doc_type: str = Field(max_length=50)
    doc_title: str = Field(max_length=200)
    action: Literal["draft", "improve"] = "draft"
    structure: list[str] = Field(default_factory=list, max_length=20)
    profile_facts: list[str] = Field(default_factory=list, max_length=12)
    user_input: str = Field(min_length=40, max_length=8000)
    target_university: str = Field(default="", max_length=255)
    target_program: str = Field(default="", max_length=255)


class DraftReply(BaseModel):
    content: str


LLM = Callable[[list[dict]], str]


def make_llm(settings: Settings) -> Assistant | None:
    """The AI model chosen in the settings (Claude, Grok, Groq, Gemini or OpenAI), or None."""
    return make_assistant(settings.llm_choice())


# Prisma accepts extra settings in DATABASE_URL that the PostgreSQL driver here rejects.
_PRISMA_ONLY = {"schema", "connection_limit", "pool_timeout", "pgbouncer", "statement_cache_size", "socket_timeout"}


def libpq_url(url: str) -> str:
    """The database URL without Prisma-only query settings."""
    from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

    if "?" not in url:
        return url
    parts = urlsplit(url)
    keep = [(k, v) for k, v in parse_qsl(parts.query, keep_blank_values=True) if k not in _PRISMA_ONLY]
    return urlunsplit(parts._replace(query=urlencode(keep)))


def make_connect(settings: Settings) -> Callable[[], Any]:
    def connect():
        import psycopg

        return psycopg.connect(libpq_url(settings.database_url), connect_timeout=5)

    return connect


def create_app(
    settings: Settings | None = None,
    llm: LLM | None = None,
    retriever: Callable[[str], list[Doc]] | None = None,
) -> FastAPI:
    settings = settings or get_settings()
    if llm is None:
        llm = make_llm(settings)
    if retriever is None:
        connect = make_connect(settings)
        retriever = lambda q: retrieve(q, connect, settings.max_context_docs)  # noqa: E731

    app = FastAPI(title="Beyond Borders AI", docs_url=None, redoc_url=None)

    def require_token(x_service_token: str = Header(default="")) -> None:
        # Refuse everything if no token is configured, so the service is never left open.
        if not settings.service_token or not hmac.compare_digest(x_service_token, settings.service_token):
            raise HTTPException(status_code=401, detail="Unauthorized")

    if isinstance(llm, Assistant):
        # Find a working model in the background, so the first question isn't slowed down.
        import threading

        threading.Thread(target=llm.resolve_model, daemon=True).start()

    @app.get("/health")
    def health() -> dict:
        info = llm.describe() if isinstance(llm, Assistant) else {"provider": "custom" if llm else None, "model": None, "last_error": None}
        return {"status": "ok", "llm": bool(llm), **info}

    @app.post("/chat", response_model=ChatReply, dependencies=[Depends(require_token)])
    def chat(req: ChatRequest) -> ChatReply:
        try:
            docs = retriever(req.message)
        except Exception:  # database down: answer without records rather than fail
            log.exception("retrieval failed")
            docs = []

        def sources_for(used: list[Doc]) -> list[Source]:
            out: list[Source] = []
            seen_links: set[str] = set()
            for d in used:  # one entry per page, even if several records come from it
                if d.link in seen_links:
                    continue
                seen_links.add(d.link)
                out.append(Source(title=d.title, link=d.link, source_url=d.source_url, verified=d.verified))
            return out

        def records_reply() -> ChatReply:
            focused = focus_docs(docs, req.message)
            return ChatReply(answer=records_only_answer(focused, req.message), sources=sources_for(focused), used_ai=False)

        sources = sources_for(docs)
        if llm is None:
            return records_reply()
        try:
            answer = llm(chat_messages(req.message, [t.model_dump() for t in req.history], req.profile_facts, docs))
        except Exception:
            log.warning("AI call failed: %s", llm.describe().get("last_error") if isinstance(llm, Assistant) else "error")
            return records_reply()
        if not answer:
            return records_reply()
        return ChatReply(answer=answer, sources=sources, used_ai=True)

    @app.post("/documents/draft", response_model=DraftReply, dependencies=[Depends(require_token)])
    def draft(req: DraftRequest) -> DraftReply:
        if llm is None:
            # Express falls back to its own outline when it gets an error here.
            raise HTTPException(status_code=503, detail="AI drafting is not configured")
        try:
            content = llm(draft_messages(req.model_dump()))
        except Exception:
            log.warning("AI draft failed")
            raise HTTPException(status_code=502, detail="AI drafting failed")
        if not content:
            raise HTTPException(status_code=502, detail="Empty draft")
        return DraftReply(content=content)

    return app


# Run with: uvicorn app.main:app --port 8000
app = create_app()
