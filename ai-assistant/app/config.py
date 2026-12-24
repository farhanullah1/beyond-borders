"""Settings, read from environment variables (see .env.example)."""
import os
from dataclasses import dataclass

from .llm import ORDER, PROVIDERS


def _load_dotenv(path: str = ".env") -> None:
    """Minimal .env loader so the service runs without extra packages. Real env vars win."""
    if not os.path.exists(path):
        return
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, _, value = line.partition("=")
            os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


@dataclass(frozen=True)
class Settings:
    database_url: str
    service_token: str
    # Kept for older .env files: an xAI key on its own still switches Grok on.
    xai_api_key: str = ""
    xai_model: str = ""
    xai_base_url: str = "https://api.x.ai/v1"
    max_context_docs: int = 6
    # The AI provider in use: anthropic | xai | groq | gemini | openai ("" = none).
    provider: str = ""
    api_key: str = ""
    model: str = ""  # "" = pick a current model automatically
    base_url: str = ""
    # Most web searches Claude may run for one answer (each costs about one US cent). 0 = never.
    web_search_max: int = 3

    def llm_choice(self) -> tuple[str, str, str, str] | None:
        """(provider, api key, model, base url), or None when no AI key is set."""
        if self.provider and self.api_key:
            return self.provider, self.api_key, self.model, self.base_url or PROVIDERS[self.provider]["base_url"]
        if self.xai_api_key:
            return "xai", self.xai_api_key, self.xai_model, self.xai_base_url or PROVIDERS["xai"]["base_url"]
        return None

    @property
    def llm_enabled(self) -> bool:
        return self.llm_choice() is not None


def _pick_provider() -> tuple[str, str]:
    """AI_PROVIDER if its key is set, otherwise the first provider that has a key."""
    def key_for(name: str) -> str:
        for var in PROVIDERS[name]["keys"]:
            value = os.getenv(var, "").strip()
            if value:
                return value
        return ""

    wanted = os.getenv("AI_PROVIDER", "").strip().lower()
    if wanted in PROVIDERS and key_for(wanted):
        return wanted, key_for(wanted)
    for name in ORDER:
        key = key_for(name)
        if key:
            return name, key
    return "", ""


def get_settings() -> Settings:
    _load_dotenv()
    provider, key = _pick_provider()
    model = os.getenv("AI_MODEL", "").strip()
    if not model and provider == "xai":
        model = os.getenv("XAI_MODEL", "").strip()
    try:
        max_docs = max(2, min(12, int(os.getenv("AI_MAX_CONTEXT_DOCS", "6"))))
    except ValueError:
        max_docs = 6
    try:
        web_max = max(0, min(5, int(os.getenv("AI_WEB_SEARCH_MAX", "3"))))
    except ValueError:
        web_max = 3
    return Settings(
        database_url=os.getenv("DATABASE_URL", ""),
        service_token=os.getenv("AI_SERVICE_TOKEN", ""),
        provider=provider,
        api_key=key,
        model=model,
        base_url=os.getenv("AI_BASE_URL", "").strip(),
        max_context_docs=max_docs,
        web_search_max=web_max,
    )
