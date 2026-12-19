"""OpenRouter and Pinecone clients, created once per process."""

from functools import lru_cache

from rag.config import DEFAULT, OPENROUTER_BASE_URL, RagConfig, load_settings


@lru_cache(maxsize=8)
def chat_model(model: str | None = None, temperature: float = 0.0):
    from langchain_openai import ChatOpenAI

    s = load_settings()
    return ChatOpenAI(
        model=model or s["llm_model"], base_url=OPENROUTER_BASE_URL, api_key=s["openrouter_api_key"],
        temperature=temperature, timeout=30, max_retries=2,
    )


@lru_cache(maxsize=1)
def embeddings(config: RagConfig = DEFAULT):
    from langchain_openai import OpenAIEmbeddings

    s = load_settings(config)
    return OpenAIEmbeddings(
        model=s["embed_model"], openai_api_base=OPENROUTER_BASE_URL, openai_api_key=s["openrouter_api_key"],
        dimensions=config.embed_dimensions, check_embedding_ctx_length=False,
    )


@lru_cache(maxsize=1)
def pinecone_client():
    from pinecone import Pinecone

    return Pinecone(api_key=load_settings()["pinecone_api_key"])


def pinecone_index():
    return pinecone_client().Index(load_settings()["pinecone_index"])
