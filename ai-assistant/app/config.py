"""Settings, read from environment variables (see .env.example)."""
import os
from dataclasses import dataclass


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
    xai_api_key: str
    xai_model: str
    xai_base_url: str
    max_context_docs: int = 6

    @property
    def llm_enabled(self) -> bool:
        return bool(self.xai_api_key and self.xai_model)


def get_settings() -> Settings:
    _load_dotenv()
    return Settings(
        database_url=os.getenv("DATABASE_URL", ""),
        service_token=os.getenv("AI_SERVICE_TOKEN", ""),
        xai_api_key=os.getenv("XAI_API_KEY", ""),
        # Pick a current model id from https://console.x.ai (names change often).
        xai_model=os.getenv("XAI_MODEL", ""),
        xai_base_url=os.getenv("XAI_BASE_URL", "https://api.x.ai/v1"),
    )
