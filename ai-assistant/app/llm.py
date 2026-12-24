"""The AI models the assistant can use.

Switch one on by setting its API key (optionally AI_PROVIDER and AI_MODEL too):
  ANTHROPIC_API_KEY (Claude), XAI_API_KEY (Grok), GROQ_API_KEY (free tier),
  GEMINI_API_KEY (free tier), OPENAI_API_KEY.
Model names change often, so unless AI_MODEL is set the service asks the provider which
models exist and picks a suitable one. Without any key the assistant still answers,
straight from the platform's own records.
"""
from __future__ import annotations

import logging
import threading
from typing import Any, Callable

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
        "prefer": ("gemini-2.5-flash", "gemini-3-flash", "gemini-flash-latest", "gemini-2.0-flash", "flash"),
        "default": "gemini-2.5-flash",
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


def choose_model(available: list[str], prefer: tuple[str, ...]) -> str | None:
    """The best chat model from a provider's list: exact preferred names first, then the
    shortest name containing a preferred word (the base model, not a variant)."""
    names = [a.split("/", 1)[1] if a.startswith("models/") else a for a in available]
    chat = [n for n in names if not any(bad in n.lower() for bad in _NOT_CHAT)]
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

    # ---------------------------------------------------------------- models

    def _list_models(self) -> list[str]:
        import httpx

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
                picked = choose_model(self._list_models(), PROVIDERS[self.provider]["prefer"])
            except Exception as exc:  # listing models is optional; the default usually works
                log.warning("could not list %s models: %s", self.provider, type(exc).__name__)
            self.model = picked or self.fixed_model or PROVIDERS[self.provider]["default"]
            log.info("assistant using %s model %s", self.label, self.model)
            return self.model

    # ---------------------------------------------------------------- calls

    def _anthropic_headers(self) -> dict[str, str]:
        return {"x-api-key": self._key, "anthropic-version": "2023-06-01", "content-type": "application/json"}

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
        return self._call_openai_style(model, messages)

    def __call__(self, messages: list[dict]) -> str:
        model = self.resolve_model()
        try:
            text = self._call(model, messages)
        except LookupError:
            # The model was retired: pick again from the provider's current list, once.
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

    def describe(self) -> dict[str, Any]:
        return {"provider": self.label, "model": self.model, "last_error": self.last_error}


def _describe(exc: Exception) -> str:
    """A short, safe description of a failed call (never the key or the request)."""
    status = getattr(exc, "status_code", None) or getattr(getattr(exc, "response", None), "status_code", None)
    hint = {401: "the API key was rejected", 403: "the API key isn't allowed to use this model",
            429: "the provider's rate limit or free quota was reached"}.get(status or 0, "")
    return f"{type(exc).__name__}{f' {status}' if status else ''}{f': {hint}' if hint else ''}"


def make_assistant(choice: tuple[str, str, str, str] | None) -> Assistant | None:
    if not choice:
        return None
    provider, key, model, base_url = choice
    return Assistant(provider, key, model, base_url)
