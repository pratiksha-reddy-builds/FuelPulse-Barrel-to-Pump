"""Every Ask FuelPulse tunable in one place, so evaluation runs can vary them by name.

Keys are read only from backend/.env (never from the shell environment), per AGENTS.md.
"""

from dataclasses import dataclass, replace
from pathlib import Path

from dotenv import dotenv_values

BACKEND = Path(__file__).resolve().parents[1]
ENV_FILE = BACKEND / ".env"
DOCS_DIR = BACKEND / "data" / "docs"
INDEX_DIR = BACKEND / "data" / "index"

OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1"
TOKEN_ENCODING = "cl100k_base"  # tokenizer used by text-embedding-3-small


@dataclass(frozen=True)
class RagConfig:
    name: str = "default"
    # Models (OpenRouter ids)
    llm_model: str = "openai/gpt-4o-mini"
    embed_model: str = "openai/text-embedding-3-small"
    embed_dimensions: int = 1536
    # Chunking
    chunk_tokens: int = 350
    chunk_overlap: float = 0.15
    min_section_tokens: int = 80  # shorter sections are merged into the next one
    # Pinecone
    pinecone_index: str = "fuelpulse-docs"
    pinecone_cloud: str = "aws"
    pinecone_region: str = "us-east-1"
    embed_batch_size: int = 64

    @property
    def overlap_tokens(self) -> int:
        return round(self.chunk_tokens * self.chunk_overlap)

    @property
    def pinecone_namespace(self) -> str:
        """One Pinecone namespace per chunk size, so 200/350/600 runs can coexist in one index."""
        return f"docs-{self.chunk_tokens}"

    @property
    def chunks_file(self) -> Path:
        return INDEX_DIR / f"chunks_{self.chunk_tokens}.jsonl"


DEFAULT = RagConfig()

# Named variants for evaluation comparison runs (Step 4).
CONFIGS = {
    "default": DEFAULT,
    "chunks-200": replace(DEFAULT, name="chunks-200", chunk_tokens=200),
    "chunks-600": replace(DEFAULT, name="chunks-600", chunk_tokens=600),
}


def load_settings(config: RagConfig = DEFAULT) -> dict:
    """Keys and model overrides from backend/.env. Raises if a required key is missing."""
    env = dotenv_values(ENV_FILE) if ENV_FILE.exists() else {}
    settings = {
        "openrouter_api_key": (env.get("OPENROUTER_API_KEY") or "").strip(),
        "pinecone_api_key": (env.get("PINECONE_API_KEY") or "").strip(),
        "pinecone_index": (env.get("PINECONE_INDEX") or config.pinecone_index).strip(),
        "llm_model": (env.get("LLM_MODEL") or config.llm_model).strip(),
        "embed_model": (env.get("EMBED_MODEL") or config.embed_model).strip(),
    }
    missing = [k.upper() for k in ("openrouter_api_key", "pinecone_api_key") if not settings[k]]
    if missing:
        raise RuntimeError(f"Missing in backend/.env: {', '.join(missing)}")
    return settings
