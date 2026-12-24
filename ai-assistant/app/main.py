"""Beyond Borders AI service (Module 9).

Called only by the Express server, which handles login, rate limits and the student profile.
Endpoints:
  GET  /health            -> status, and which AI model (if any) is switched on
  POST /chat              -> grounded answer + sources
  POST /documents/draft   -> document draft (Module 7)
  POST /scholarships/discover, /scholarships/next-round -> web research for automatic updates
"""
from __future__ import annotations

import hmac
import logging
from typing import Any, Callable, Literal

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

from .config import Settings, get_settings
import re

from .autopilot import add_research_routes
from .direct import Direct, direct_answer
from .knowledge import Knowledge, KnowledgeCache
from .llm import Assistant, make_assistant
from .prompts import chat_messages, draft_messages, records_only_answer
from .retrieval import Doc, detect_intents, focus_docs, retrieve

log = logging.getLogger("beyond_borders.ai")
# Our own messages (which model answers, why a call failed) go to the service log at INFO level;
# other libraries keep their defaults.
if not log.handlers:
    _handler = logging.StreamHandler()
    _handler.setFormatter(logging.Formatter("%(levelname)s: %(message)s"))
    log.addHandler(_handler)
    log.setLevel(logging.INFO)
    log.propagate = False


class Turn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=4000)


class MatchIn(BaseModel):
    """One of the student's scholarship matches, worked out by the Express server."""
    name: str = Field(max_length=255)
    country: str = Field(max_length=100)
    degree_level: str = Field(max_length=50)
    status: str = Field(max_length=20)
    opens: str | None = Field(default=None, max_length=10)
    closes: str = Field(max_length=10)
    label: str = Field(max_length=60)
    met: list[str] = Field(default_factory=list, max_length=8)
    not_met: list[str] = Field(default_factory=list, max_length=8)
    check: list[str] = Field(default_factory=list, max_length=8)
    link: str = Field(max_length=200)
    verified: bool = False


class ChatRequest(BaseModel):
    message: str = Field(min_length=2, max_length=1000)
    history: list[Turn] = Field(default_factory=list, max_length=20)
    profile_facts: list[str] = Field(default_factory=list, max_length=12)
    matches: list[MatchIn] = Field(default_factory=list, max_length=10)
    today: str | None = Field(default=None, max_length=10)
    web: bool = True


class WebSource(BaseModel):
    title: str
    url: str


class Source(BaseModel):
    title: str
    link: str
    source_url: str | None
    verified: bool


class ChatReply(BaseModel):
    answer: str
    sources: list[Source]
    used_ai: bool
    web_sources: list[WebSource] = Field(default_factory=list)
    used_web: bool = False
    # Gemini only: Google's "search suggestions" HTML, which Google asks apps to show with the answer.
    search_widget: str | None = None


# Questions where the student's own scholarship matches are the answer.
_FOR_ME = re.compile(r"\b(for me|my profile|eligible|eligibility|match(es|ing)?|suit(s|able)?|qualify|should i apply|can i (get|apply))\b", re.I)


def wants_matches(question: str) -> bool:
    return "scholarship" in detect_intents(question) or bool(_FOR_ME.search(question))


def mentioned(match: dict, answer: str) -> bool:
    """True if the answer names this scholarship (its full name or its first two words)."""
    text = answer.lower()
    name = str(match.get("name", "")).lower()
    short = " ".join(name.split()[:2])
    return bool(name) and (name in text or (len(short) >= 6 and short in text))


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
    knowledge: Callable[[], Knowledge] | None = None,
) -> FastAPI:
    settings = settings or get_settings()
    if llm is None:
        llm = make_llm(settings)
    if retriever is None:
        connect = make_connect(settings)
        retriever = lambda q: retrieve(q, connect, settings.max_context_docs)  # noqa: E731
    if knowledge is None:
        # Whole tables for direct answers; without a database there is nothing to read.
        knowledge = KnowledgeCache(make_connect(settings)) if settings.database_url else Knowledge

    app = FastAPI(title="Beyond Borders AI", docs_url=None, redoc_url=None)

    def require_token(x_service_token: str = Header(default="")) -> None:
        # Refuse everything if no token is configured, so the service is never left open.
        if not settings.service_token or not hmac.compare_digest(x_service_token, settings.service_token):
            raise HTTPException(status_code=401, detail="Unauthorized")

    import threading

    if isinstance(llm, Assistant):
        # Find a working model in the background, so the first question isn't slowed down.
        threading.Thread(target=llm.warm_up, daemon=True).start()
    if isinstance(knowledge, KnowledgeCache):
        # Read the records for direct answers now rather than on the first question.
        threading.Thread(target=knowledge, daemon=True).start()

    @app.get("/health")
    def health() -> dict:
        info = llm.describe() if isinstance(llm, Assistant) else {"provider": "custom" if llm else None, "model": None, "last_error": None}
        return {"status": "ok", "llm": bool(llm), **info}

    @app.post("/chat", response_model=ChatReply, dependencies=[Depends(require_token)])
    def chat(req: ChatRequest) -> ChatReply:
        matches = [m.model_dump() for m in req.matches]
        history = [t.model_dump() for t in req.history]
        try:
            kb = knowledge()
        except Exception:  # noqa: BLE001
            log.exception("could not read records for direct answers")
            kb = Knowledge()
        try:
            direct = direct_answer(req.message, kb, history, req.profile_facts, matches, req.today)
        except Exception:  # noqa: BLE001 - never let one odd question break the chat
            log.exception("direct answer failed")
            direct = Direct(text="", answered=False)
        has_kb = bool(kb.countries or kb.scholarships)

        def direct_reply() -> ChatReply:
            return ChatReply(answer=direct.text, used_ai=False,
                             sources=[Source(**s) for s in direct.sources])

        if llm is None and direct.answered:
            return direct_reply()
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

        # With the records loaded, the topic decides whether the answer is about the student's matches
        # (so "When does Türkiye Scholarships open?" isn't answered with the match list).
        for_me = direct.for_me if has_kb else wants_matches(req.message)

        def match_sources(chosen: list[dict]) -> list[Source]:
            return [Source(title=m["name"], link=m["link"], source_url=None, verified=m["verified"]) for m in chosen]

        def records_reply() -> ChatReply:
            if direct.answered:
                return direct_reply()
            focused = focus_docs(docs, req.message)
            shown = matches[:5] if for_me else []
            picked = match_sources(shown)
            links = {s.link for s in picked}
            return ChatReply(answer=records_only_answer(focused, req.message, shown, closest=has_kb),
                             sources=picked + [s for s in sources_for(focused) if s.link not in links], used_ai=False)

        if llm is None:
            return records_reply()
        web_uses = settings.web_search_max if req.web else 0
        web_on = isinstance(llm, Assistant) and web_uses > 0 and llm.supports_web()
        messages = chat_messages(req.message, history, req.profile_facts, docs,
                                 matches=matches, today=req.today, web=web_on,
                                 facts=direct.text if direct.answered else None)
        widget = None
        try:
            if isinstance(llm, Assistant):
                out = llm.answer(messages, web_uses=web_uses if web_on else 0)
                answer, cites, widget = out["text"], out["cites"], out.get("widget")
            else:
                answer, cites = llm(messages), []
        except Exception:
            log.warning("AI call failed: %s", llm.describe().get("last_error") if isinstance(llm, Assistant) else "error")
            return records_reply()
        if not answer:
            return records_reply()
        named = [m for m in matches if mentioned(m, answer)]
        if for_me and not named:
            named = matches[:3]
        picked = match_sources(named[:5])
        for s in direct.sources if direct.answered else []:  # the records the worked-out facts came from
            if all(p.link != s["link"] for p in picked):
                picked.append(Source(**s))
        links = {s.link for s in picked}
        return ChatReply(answer=answer, sources=(picked + [s for s in sources_for(docs) if s.link not in links])[:8], used_ai=True,
                         web_sources=[WebSource(title=c["title"], url=c["url"]) for c in cites[:6]], used_web=bool(cites),
                         search_widget=widget[:20000] if widget and cites else None)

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

    add_research_routes(app, llm, require_token)
    return app


# Run with: uvicorn app.main:app --port 8000
app = create_app()
