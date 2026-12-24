"""The AI models the assistant can use.

Switch one on by setting its API key (optionally AI_PROVIDER and AI_MODEL too):
  ANTHROPIC_API_KEY (Claude), XAI_API_KEY (Grok), GROQ_API_KEY (free tier),
  GEMINI_API_KEY (free tier), OPENAI_API_KEY.
Model names change often, so unless AI_MODEL is set the service asks the provider which
models exist and picks a suitable one. Without any key the assistant still answers,
straight from the platform's own records.

Web search (current deadlines, new rounds) works with three of them: Claude (Anthropic's web
search), Gemini (Grounding with Google Search; free on Gemini 2.5 Flash-Lite, up to 500 a day)
and Grok (xAI's web search). Groq and OpenAI keys answer without the web.

Gemini is always called through Google's own API with the x-goog-api-key header. Google AI
Studio now hands out "AQ." keys, which its OpenAI-style endpoint rejects (it reads a Bearer
token as an OAuth token); Google's own API takes both those and the older "AIza" keys.
"""
from __future__ import annotations

import logging
import os
import re
import threading
import time
from typing import Any, Callable
from urllib.parse import urlsplit

log = logging.getLogger("beyond_borders.ai")

PROVIDERS: dict[str, dict[str, Any]] = {
    "anthropic": {
        "label": "Claude (Anthropic)",
        "keys": ("ANTHROPIC_API_KEY", "CLAUDE_API_KEY"),
        "base_url": "https://api.anthropic.com/v1",
        "prefer": ("claude-haiku-5-5", "claude-sonnet-5-5", "haiku", "sonnet"),
        "default": "claude-haiku-5-5",
    },
    "xai": {
        "label": "Grok (xAI)",
        "keys": ("XAI_API_KEY", "GROK_API_KEY"),
        "base_url": "https://api.x.ai/v1",
        "prefer": ("grok-4-1-fast-non-reasoning", "grok-4-fast-non-reasoning", "non-reasoning", "grok-3-mini", "grok-4-fast", "grok-4", "grok-3", "grok"),
        "default": "grok-3-mini",
    },
    "groq": {
        "label": "Groq",
        "keys": ("GROQ_API_KEY",),
        "base_url": "https://api.groq.com/openai/v1",
        "prefer": ("llama-3.3-70b-versatile", "gpt-oss-120b", "llama-4-maverick", "llama-4-scout", "kimi-k2", "gpt-oss-20b", "llama"),
        "default": "llama-3.3-70b-versatile",
    },
    "gemini": {
        "label": "Gemini (Google)",
        "keys": ("GEMINI_API_KEY", "GOOGLE_API_KEY"),
        "base_url": "https://generativelanguage.googleapis.com/v1beta/openai/",
        "prefer": ("gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash", "gemini-flash-latest", "gemini-3.5-flash-lite",
                   "gemini-3.1-flash-lite", "gemini-2.5-flash-lite", "gemini-2.5-flash", "flash"),
        "default": "gemini-flash-latest",
    },
    "openai": {
        "label": "OpenAI",
        "keys": ("OPENAI_API_KEY",),
        "base_url": "https://api.openai.com/v1",
        "prefer": ("gpt-5-mini", "gpt-4.1-mini", "gpt-4o-mini", "gpt-5"),
        "default": "gpt-5-mini",
    },
}
# Order used when several keys are set and AI_PROVIDER doesn't say which one to use.
ORDER = ("anthropic", "xai", "groq", "gemini", "openai")

# Models that can't hold a normal text conversation.
_NOT_CHAT = ("image", "tts", "audio", "live", "embed", "guard", "whisper", "transcri", "realtime",
             "moderation", "native", "computer", "search", "vision", "code")

LLM = Callable[[list[dict]], str]


# Claude's built-in web tools (versions that every current Claude model accepts).
WEB_SEARCH_TOOL = os.getenv("AI_WEB_SEARCH_TOOL", "web_search_20250305").strip() or "web_search_20250305"
WEB_FETCH_TOOL = os.getenv("AI_WEB_FETCH_TOOL", "web_fetch_20250910").strip() or "web_fetch_20250910"
# Providers whose keys can search the web, and Gemini's model with free Google Search.
WEB_PROVIDERS = ("anthropic", "gemini", "xai")
GEMINI_WEB_MODEL = "gemini-2.5-flash-lite"
# Gemini's thinking counts towards maxOutputTokens, so leave room for it on top of the answer.
GEMINI_THINKING_ROOM = 3000
GEMINI_MAX_ROOM = 16000
_DOMAIN = re.compile(r"^[a-z0-9-]+(\.[a-z0-9-]+)+$")


def gemini_thinking(model: str) -> dict[str, Any] | None:
    """Keep thinking short: answers come from the records we send, so speed matters more.
    Gemini 3 takes a thinking level, 2.5 Flash a budget; other models keep their default."""
    m = model.lower()
    if m.startswith("gemini-3") or m.endswith("-latest"):
        return {"thinkingLevel": "low"}
    if m.startswith("gemini-2.5-flash") and "lite" not in m:
        return {"thinkingBudget": 0}
    return None


def gemini_text(data: dict) -> tuple[str, str, dict]:
    """The answer text (without thought summaries), why Gemini stopped, and the grounding data."""
    cand = (data.get("candidates") or [{}])[0]
    text = "".join(p.get("text", "") for p in (cand.get("content") or {}).get("parts", []) if not p.get("thought"))
    return text.strip(), str(cand.get("finishReason") or ""), cand.get("groundingMetadata") or {}
_GROK_MARKER = re.compile(r"\s?\(?\[\[?\d+\]?\]\(https?://[^)\s]+\)\)?")
# Search results tuned for students in Pakistan; AI_WEB_COUNTRY="" switches this off.
_COUNTRY = os.getenv("AI_WEB_COUNTRY", "PK").strip().upper()
USER_LOCATION = {"type": "approximate", "country": _COUNTRY, "timezone": os.getenv("AI_WEB_TIMEZONE", "Asia/Karachi")} if len(_COUNTRY) == 2 else None


def _add_page(pages: list[dict], url: Any, title: Any = None, age: Any = None) -> None:
    """Add a web page once, keeping only plain http(s) links."""
    if not isinstance(url, str) or not url.startswith(("https://", "http://")) or len(url) > 600:
        return
    if any(p["url"] == url for p in pages):
        return
    label = str(title).strip() if title else ""
    if not label or label.isdigit():
        label = urlsplit(url).hostname or url
    page = {"url": url, "title": label[:200]}
    if age:
        page["age"] = str(age)[:40]
    pages.append(page)


class WebSearchUnavailable(Exception):
    """The provider refused the web search tool (for example, an admin turned it off)."""


class LocationRejected(Exception):
    """Claude didn't accept the search location (for example, an unsupported country code)."""


def choose_model(available: list[str], prefer: tuple[str, ...], exclude: set[str] | frozenset[str] = frozenset()) -> str | None:
    """The best chat model from a provider's list: exact preferred names first, then the
    shortest name containing a preferred word (the base model, not a variant)."""
    names = [a.split("/", 1)[1] if a.startswith("models/") else a for a in available]
    chat = [n for n in names if not any(bad in n.lower() for bad in _NOT_CHAT) and n not in exclude]
    for p in prefer:
        for n in chat:
            if n == p or n.endswith("/" + p):
                return n
    for p in prefer:
        matches = sorted((n for n in chat if p in n), key=len)
        if matches:
            return matches[0]
    return None


def split_system(messages: list[dict]) -> tuple[str, list[dict]]:
    """All system text in one block, plus the conversation with same-speaker turns merged
    and no leading assistant turn (some providers insist on that shape)."""
    system = "\n\n".join(m["content"] for m in messages if m.get("role") == "system")
    turns: list[dict] = []
    for m in messages:
        if m.get("role") not in ("user", "assistant"):
            continue
        if turns and turns[-1]["role"] == m["role"]:
            turns[-1] = {"role": m["role"], "content": turns[-1]["content"] + "\n\n" + m["content"]}
        else:
            turns.append({"role": m["role"], "content": m["content"]})
    while turns and turns[0]["role"] != "user":
        turns.pop(0)
    return system, turns


class Assistant:
    """Calls the chosen provider and remembers which model works."""

    def __init__(self, provider: str, api_key: str, model: str, base_url: str):
        self.provider = provider
        self.label = PROVIDERS[provider]["label"]
        self.fixed_model = model
        self.model = model or None
        self.base_url = base_url.rstrip("/") + ("/" if provider == "gemini" else "")
        self._key = api_key
        self._lock = threading.Lock()
        self._client = None
        self.last_error: str | None = None
        # True once the provider has accepted the key, False if it refused it, None if not checked yet.
        self.key_ok: bool | None = None
        # Google's own words for the last refused call (shortened), shown on the admin page.
        self.provider_error: str | None = None
        self.web_ok = True
        self.location_ok = True
        self._web_paused_until = 0.0
        self._bad_models: set[str] = set()

    # ---------------------------------------------------------------- models

    def _list_models(self) -> list[str]:
        import httpx

        if self.provider == "gemini":
            names: list[str] = []
            token = ""
            for _ in range(5):  # the list comes in pages
                params: dict[str, Any] = {"pageSize": 1000}
                if token:
                    params["pageToken"] = token
                r = httpx.get(f"{self._gemini_root()}/models", headers=self._gemini_headers(), params=params, timeout=10)
                r.raise_for_status()
                data = r.json()
                for m in data.get("models", []) or []:
                    methods = m.get("supportedGenerationMethods") or ["generateContent"]
                    if m.get("name") and "generateContent" in methods:
                        names.append(m["name"])
                token = data.get("nextPageToken") or ""
                if not token:
                    break
            return names
        if self.provider == "anthropic":
            r = httpx.get(f"{self.base_url}/models", headers=self._anthropic_headers(), params={"limit": 100}, timeout=10)
        else:
            r = httpx.get(f"{self.base_url.rstrip('/')}/models", headers={"Authorization": f"Bearer {self._key}"}, timeout=10)
        r.raise_for_status()
        return [m.get("id", "") for m in r.json().get("data", []) if m.get("id")]

    def resolve_model(self, force: bool = False) -> str:
        with self._lock:
            if self.model and not force:
                return self.model
            if self.fixed_model and not force:
                self.model = self.fixed_model
                return self.model
            picked = None
            try:
                picked = choose_model(self._list_models(), PROVIDERS[self.provider]["prefer"], self._bad_models)
                self.key_ok = True  # the provider listed its models for this key
            except Exception as exc:  # listing models is optional; the default usually works
                log.warning("could not list %s models: %s", self.provider, _describe(exc))
                if _status(exc) in (400, 401, 403):
                    self.key_ok = False
                    self.last_error = _describe(exc)
            self.model = picked or self.fixed_model or PROVIDERS[self.provider]["default"]
            log.info("assistant using %s model %s", self.label, self.model)
            return self.model

    # ---------------------------------------------------------------- calls

    def _anthropic_headers(self) -> dict[str, str]:
        return {"x-api-key": self._key, "anthropic-version": "2023-06-01", "content-type": "application/json"}

    def _gemini_root(self) -> str:
        """Google's own Gemini API (".../v1beta"), whatever OpenAI-style base URL was configured."""
        return self.base_url.split("/openai")[0].rstrip("/")

    def _gemini_headers(self) -> dict[str, str]:
        # x-goog-api-key works for both "AQ." and "AIza" keys; a Bearer header doesn't for "AQ." keys.
        return {"x-goog-api-key": self._key, "content-type": "application/json"}

    @staticmethod
    def _gemini_body(messages: list[dict], room: int, thinking: dict | None = None, tools: list[dict] | None = None) -> dict:
        system, turns = split_system(messages)
        config: dict[str, Any] = {"temperature": 0.3, "maxOutputTokens": room}
        if thinking:
            config["thinkingConfig"] = thinking
        body: dict[str, Any] = {
            "contents": [{"role": "model" if t["role"] == "assistant" else "user", "parts": [{"text": t["content"]}]} for t in turns],
            "generationConfig": config,
        }
        if tools:
            body["tools"] = tools
        if system:
            body["systemInstruction"] = {"parts": [{"text": system}]}
        return body

    def _call_gemini(self, model: str, messages: list[dict], max_tokens: int = 1200, timeout: float = 45) -> str:
        """A plain Gemini answer through Google's own API."""
        import httpx

        url = f"{self._gemini_root()}/models/{model}:generateContent"
        thinking = gemini_thinking(model)
        room = max_tokens + GEMINI_THINKING_ROOM
        for _ in range(3):
            r = httpx.post(url, headers=self._gemini_headers(), json=self._gemini_body(messages, room, thinking), timeout=timeout)
            low = r.text.lower() if r.status_code >= 400 else ""
            if r.status_code >= 400:
                self.provider_error = google_error(r)
                log.warning("Gemini %s with %s: %s", r.status_code, model, self.provider_error)
            if r.status_code == 400 and thinking and "thinking" in low:
                thinking = None  # this model doesn't take that thinking setting: ask again without it
                continue
            if r.status_code == 404 or (r.status_code == 400 and "model" in low and ("not found" in low or "not supported" in low)):
                raise LookupError("model not found")
            if _not_open_to_key(r.status_code, low):
                raise LookupError("model isn't open to this key (no free quota, or paid plan only)")
            r.raise_for_status()
            text, finish, _ = gemini_text(r.json())
            self.provider_error = None
            if text or finish != "MAX_TOKENS" or room >= GEMINI_MAX_ROOM:
                return text
            room = GEMINI_MAX_ROOM  # thinking used all the room: once more with plenty
        return ""

    def _call_anthropic(self, model: str, messages: list[dict]) -> str:
        import httpx

        system, turns = split_system(messages)
        r = httpx.post(f"{self.base_url}/messages", headers=self._anthropic_headers(), timeout=45,
                       json={"model": model, "max_tokens": 1200, "temperature": 0.3, "system": system, "messages": turns})
        if r.status_code == 404:
            raise LookupError("model not found")
        r.raise_for_status()
        return "".join(b.get("text", "") for b in r.json().get("content", []) if b.get("type") == "text").strip()

    def _call_openai_style(self, model: str, messages: list[dict]) -> str:
        import openai

        if self._client is None:
            self._client = openai.OpenAI(api_key=self._key, base_url=self.base_url, timeout=45, max_retries=1)
        system, turns = split_system(messages)
        msgs = ([{"role": "system", "content": system}] if system else []) + turns
        try:
            resp = self._client.chat.completions.create(model=model, messages=msgs, temperature=0.3, max_tokens=1200)
        except openai.NotFoundError as exc:
            raise LookupError("model not found") from exc
        except openai.BadRequestError as exc:
            text = str(exc).lower()
            if "model" in text and ("not found" in text or "does not exist" in text or "decommissioned" in text):
                raise LookupError("model not found") from exc
            # Newer reasoning models reject temperature/max_tokens: retry with the plain form.
            resp = self._client.chat.completions.create(model=model, messages=msgs, max_completion_tokens=2000)
        return (resp.choices[0].message.content or "").strip()

    def _call(self, model: str, messages: list[dict]) -> str:
        if self.provider == "anthropic":
            return self._call_anthropic(model, messages)
        if self.provider == "gemini":
            return self._call_gemini(model, messages)
        return self._call_openai_style(model, messages)

    def __call__(self, messages: list[dict]) -> str:
        model = self.resolve_model()
        try:
            text = self._call(model, messages)
        except LookupError:
            # The model was retired (or isn't open to this key): pick again, once.
            self._bad_models.add(model)
            model = self.resolve_model(force=True)
            try:
                text = self._call(model, messages)
            except Exception as exc:
                self.last_error = _describe(exc)
                raise
        except Exception as exc:
            self.last_error = _describe(exc)
            raise
        self.last_error = None
        return text

    # ---------------------------------------------------------------- web search

    def supports_web(self) -> bool:
        """True when answers can check the web: a Claude, Gemini or Grok key, not switched off,
        and not paused after the provider refused (for example a used-up daily quota)."""
        setting = os.getenv("AI_WEB_SEARCH", "on").strip().lower()
        return (self.provider in WEB_PROVIDERS and self.web_ok and time.time() >= self._web_paused_until
                and setting not in ("off", "0", "false", "no"))

    def _pause_web(self, exc: Exception) -> None:
        """After a refusal, answer without the web for a while instead of failing every question."""
        status = getattr(getattr(exc, "response", None), "status_code", None)
        self._web_paused_until = time.time() + (6 * 3600 if status == 429 else 1800)

    def web_model(self) -> str:
        """Gemini's free plan offers Google Search only on some models; the others use the chat model."""
        chosen = os.getenv("AI_WEB_MODEL", "").strip()
        if chosen:
            return chosen
        return GEMINI_WEB_MODEL if self.provider == "gemini" else self.resolve_model()

    def _claude_with_tools(self, model: str, messages: list[dict], tools: list[dict], max_tokens: int,
                           timeout: float = 120) -> dict[str, Any]:
        """One Claude turn with Anthropic's server tools (web search, web fetch).
        Returns the answer text, the pages it cites and every page it saw."""
        import httpx

        system, turns = split_system(messages)
        paused: list[dict] = []
        texts: list[str] = []
        cites: list[dict] = []
        seen: list[dict] = []
        for _ in range(5):  # a long search turn can pause; sending it back lets Claude finish
            convo = turns + ([{"role": "assistant", "content": paused}] if paused else [])
            r = httpx.post(f"{self.base_url}/messages", headers=self._anthropic_headers(), timeout=timeout,
                           json={"model": model, "max_tokens": max_tokens, "system": system, "messages": convo, "tools": tools})
            if r.status_code == 400 and "user_location" in r.text.lower():
                raise LocationRejected(r.text[:300])
            if r.status_code == 400 and any(w in r.text.lower() for w in ("web search", "web_search", "web fetch", "web_fetch", "server tool")):
                raise WebSearchUnavailable(r.text[:300])
            if r.status_code == 404:
                raise LookupError("model not found")
            r.raise_for_status()
            data = r.json()
            blocks = data.get("content", []) or []
            for b in blocks:
                kind = b.get("type")
                if kind == "text":
                    texts.append(b.get("text", ""))
                    for c in b.get("citations") or []:
                        _add_page(cites, c.get("url"), c.get("title"))
                elif kind == "web_search_tool_result" and isinstance(b.get("content"), list):
                    for item in b["content"]:
                        _add_page(seen, item.get("url"), item.get("title"), item.get("page_age"))
                elif kind == "web_fetch_tool_result" and isinstance(b.get("content"), dict):
                    res = b["content"]
                    if res.get("type") == "web_fetch_result":
                        _add_page(seen, res.get("url"), (res.get("content") or {}).get("title"))
            if data.get("stop_reason") != "pause_turn":
                break
            paused = paused + blocks
        for page in cites:
            _add_page(seen, page["url"], page["title"])
        return {"text": "".join(texts).strip(), "cites": cites, "seen": seen, "widget": None}

    def _gemini_with_search(self, model: str, messages: list[dict], max_tokens: int, timeout: float = 60) -> dict[str, Any]:
        """Gemini with Grounding with Google Search (Gemini's own API, not the OpenAI-style one)."""
        import httpx

        body = self._gemini_body(messages, max_tokens + GEMINI_THINKING_ROOM, gemini_thinking(model), [{"google_search": {}}])
        r = httpx.post(f"{self._gemini_root()}/models/{model}:generateContent", timeout=timeout, json=body,
                       headers=self._gemini_headers())
        low = r.text.lower() if r.status_code >= 400 else ""
        if r.status_code >= 400:
            log.warning("Gemini search %s with %s: %s", r.status_code, model, google_error(r))
        if r.status_code == 404 or _not_open_to_key(r.status_code, low):
            raise LookupError("model not found")
        r.raise_for_status()
        text, _, meta = gemini_text(r.json())
        cites: list[dict] = []
        seen: list[dict] = []
        for chunk in meta.get("groundingChunks") or []:
            web = chunk.get("web") or {}
            site = str(web.get("domain") or web.get("title") or "").strip().lower()
            # Google gives a short-lived redirect link; the title is usually the site's name.
            _add_page(cites, web.get("uri"), site or None)
            if _DOMAIN.match(site):
                _add_page(seen, f"https://{site}/", site)
        widget = (meta.get("searchEntryPoint") or {}).get("renderedContent")
        return {"text": text.strip(), "cites": cites, "seen": seen, "widget": widget if isinstance(widget, str) else None}

    def _grok_with_search(self, model: str, messages: list[dict], max_tokens: int, timeout: float = 90) -> dict[str, Any]:
        """Grok with xAI's web search (the Responses API)."""
        import httpx

        system, turns = split_system(messages)
        tool: dict[str, Any] = {"type": "web_search"}
        if USER_LOCATION and self.location_ok:
            tool["user_location"] = USER_LOCATION
        body = {"model": model, "input": ([{"role": "system", "content": system}] if system else []) + turns,
                "tools": [tool], "max_output_tokens": max_tokens}
        r = httpx.post(f"{self.base_url.rstrip('/')}/responses", timeout=timeout, json=body,
                       headers={"Authorization": f"Bearer {self._key}", "content-type": "application/json"})
        low = r.text.lower() if r.status_code >= 400 else ""
        if r.status_code == 400 and "user_location" in low:
            raise LocationRejected(r.text[:300])
        if r.status_code == 404:
            raise LookupError("model not found")
        if r.status_code == 400 and ("web_search" in low or "tool" in low):
            raise WebSearchUnavailable(r.text[:300])
        r.raise_for_status()
        data = r.json()
        texts: list[str] = []
        cites: list[dict] = []
        seen: list[dict] = []
        for item in data.get("output") or []:
            if item.get("type") != "message":
                continue
            for part in item.get("content") or []:
                if part.get("type") == "output_text":
                    texts.append(part.get("text", ""))
                    for ann in part.get("annotations") or []:
                        if ann.get("type") == "url_citation":
                            _add_page(cites, ann.get("url"), ann.get("title"))
        for c in data.get("citations") or []:
            if isinstance(c, str):
                _add_page(seen, c)
            elif isinstance(c, dict):
                _add_page(seen, c.get("url"), c.get("title"))
        for page in cites:
            _add_page(seen, page["url"], page["title"])
        # Grok writes inline markers such as [[1]](https://...); the app lists the pages itself.
        text = _GROK_MARKER.sub("", "".join(texts)).strip()
        return {"text": text, "cites": cites or seen[:6], "seen": seen, "widget": None}

    def _with_search(self, messages: list[dict], uses: int, max_tokens: int, timeout: float, research: bool = False) -> dict[str, Any]:
        if self.provider == "anthropic":
            tools: list[dict] = [{"type": WEB_SEARCH_TOOL, "name": "web_search", "max_uses": max(1, uses)}]
            if USER_LOCATION and self.location_ok and not research:
                tools[0]["user_location"] = USER_LOCATION
            if research:
                tools.append({"type": WEB_FETCH_TOOL, "name": "web_fetch", "max_uses": 4, "max_content_tokens": 8000})
            model = os.getenv("AI_RESEARCH_MODEL", "").strip() if research else ""
            return self._claude_with_tools(model or self.resolve_model(), messages, tools, max_tokens, timeout)
        if self.provider == "gemini":
            return self._gemini_with_search(self.web_model(), messages, max_tokens, timeout)
        return self._grok_with_search(self.resolve_model(), messages, max_tokens, timeout)

    def answer(self, messages: list[dict], web_uses: int = 0, max_tokens: int = 1200) -> dict[str, Any]:
        """The answer, the web pages it cites and (Gemini) Google's search suggestions. Searches the
        web when asked to and possible; if that fails for any reason it answers without the web."""
        if web_uses > 0 and self.supports_web():
            try:
                try:
                    out = self._with_search(messages, web_uses, max_tokens, 60)
                except LocationRejected:
                    self.location_ok = False  # search without the location from now on
                    out = self._with_search(messages, web_uses, max_tokens, 60)
                if out["text"]:
                    self.last_error = None
                    return out
            except WebSearchUnavailable:
                log.warning("web search isn't available for this %s key; answering without it", self.label)
                self.web_ok = False
            except LookupError:
                if self.provider == "gemini":
                    self.web_ok = False  # the free Google Search model isn't open to this key
                else:
                    self._bad_models.add(self.model or "")
                    self.resolve_model(force=True)
            except Exception as exc:
                self.last_error = _describe(exc)
                self._pause_web(exc)
                log.warning("answer with web search failed (%s); answering without it", self.last_error)
        return {"text": self(messages), "cites": [], "seen": [], "widget": None}

    def ask(self, messages: list[dict], web_uses: int = 0, max_tokens: int = 1200) -> tuple[str, list[dict]]:
        out = self.answer(messages, web_uses, max_tokens)
        return out["text"], out["cites"]

    def research(self, messages: list[dict], searches: int = 6, fetches: int = 4, max_tokens: int = 6000) -> dict[str, Any]:
        """Web research for the scholarship updates (search, and read official pages)."""
        if not self.supports_web():
            raise RuntimeError("web research needs a Claude, Gemini or Grok key")
        try:
            out = self._with_search(messages, searches, max_tokens, 240, research=True)
        except WebSearchUnavailable:
            self.web_ok = False
            raise RuntimeError("web search is turned off for this key")
        except LocationRejected:
            self.location_ok = False
            out = self._with_search(messages, searches, max_tokens, 240, research=True)
        except Exception as exc:
            self.last_error = _describe(exc)
            raise
        self.last_error = None
        return out

    def warm_up(self) -> None:
        """At start-up: pick a model and check it really answers (some listed models have no free
        quota or were retired), moving on to the next one if it doesn't. Runs in the background."""
        self.resolve_model()
        if self.key_ok is False:
            return
        probe = [{"role": "user", "content": "Reply with one word: ready"}]
        for _ in range(8):
            model = self.model or ""
            try:
                if self.provider == "gemini":
                    self._call_gemini(model, probe, max_tokens=16, timeout=30)
                else:
                    self._call(model, probe)
            except LookupError:
                self._bad_models.add(model)
                self.resolve_model(force=True)
                continue
            except Exception as exc:  # a refused key or a busy service: report it, keep the model
                self.last_error = _describe(exc)
                if _status(exc) in (400, 401, 403):
                    self.key_ok = False
                log.warning("%s check with %s failed: %s", self.label, model, self.last_error)
                return
            self.key_ok = True
            self.last_error = None
            log.info("%s answered with %s", self.label, model)
            return

    def describe(self) -> dict[str, Any]:
        error = self.last_error
        if error and self.provider_error:
            error = f"{error} ({self.provider_error})"
        return {"provider": self.label, "model": self.model, "last_error": error,
                "web_search": self.supports_web(), "key_ok": self.key_ok}


def google_error(r: Any) -> str:
    """Google's error status and message, shortened, for the logs (the response never holds the key)."""
    try:
        err = (r.json() or {}).get("error") or {}
        text = f"{err.get('status') or ''} {err.get('message') or ''}".strip()
    except Exception:  # not JSON
        text = str(getattr(r, "text", "") or "")
    return " ".join(text.split())[:300]


def _not_open_to_key(status: int, low_body: str) -> bool:
    """Gemini lists models a free key can't use: no free quota ("limit: 0") or paid plan only.
    A refusal for the whole project ("free tier is not available for this project") is not about
    one model, so trying other models wouldn't help: that one is reported as a key problem."""
    if status == 429:
        return "limit: 0" in low_body
    if status != 403 or "project" in low_body:
        return False
    return "model" in low_body and any(w in low_body for w in ("billing", "paid", "free tier", "not available"))


def _status(exc: Exception) -> int | None:
    return getattr(exc, "status_code", None) or getattr(getattr(exc, "response", None), "status_code", None)


def _describe(exc: Exception) -> str:
    """A short, safe description of a failed call (never the key or the request)."""
    status = _status(exc)
    hint = {401: "the API key was rejected", 403: "the API key isn't allowed to use this model",
            429: "the provider's rate limit or free quota was reached"}.get(status or 0, "")
    try:
        body = str(getattr(getattr(exc, "response", None), "text", "") or "").lower()
    except Exception:  # some error objects have no readable body
        body = ""
    if "free tier is not available" in body:
        hint = "Google's free tier isn't available for this key's project"
    elif "credit balance" in body or "insufficient" in body or ("billing" in body and status != 403):
        hint = "the account has no API credit left"
    return f"{type(exc).__name__}{f' {status}' if status else ''}{f': {hint}' if hint else ''}"


def make_assistant(choice: tuple[str, str, str, str] | None) -> Assistant | None:
    if not choice:
        return None
    provider, key, model, base_url = choice
    return Assistant(provider, key, model, base_url)
