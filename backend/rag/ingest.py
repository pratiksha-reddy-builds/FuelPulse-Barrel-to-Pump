"""Flow A: load the docs, clean, chunk, tag, embed and upsert to Pinecone; write chunks for BM25.

    python -m rag.ingest --dry-run            # no network: chunk and print stats
    python -m rag.ingest                       # embed + upsert (needs keys in backend/.env)
    python -m rag.ingest --config chunks-200   # another chunk size, its own Pinecone namespace
"""

import argparse
import json
import re
import statistics
from dataclasses import asdict, dataclass, field
from datetime import datetime

import frontmatter
import tiktoken
from langchain_text_splitters import MarkdownHeaderTextSplitter, RecursiveCharacterTextSplitter

from rag.clean import TITLE_OVERRIDES, clean_body, drop_title_heading, find_last_updated, split_footer
from rag.config import CONFIGS, DEFAULT, DOCS_DIR, OPENROUTER_BASE_URL, TOKEN_ENCODING, RagConfig, load_settings

# Keyword → PADD code (FuelPulse region codes). Matched case-insensitively on whole words.
REGION_KEYWORDS = {
    "R1X": ["New England", "Northeast", "PADD 1A", "Massachusetts", "Connecticut", "Maine"],
    "R1Y": ["Central Atlantic", "PADD 1B", "New York Harbor", "New York", "New Jersey", "Pennsylvania", "Philadelphia", "Northeast"],
    "R1Z": ["Lower Atlantic", "PADD 1C", "Southeast", "Florida", "Georgia", "Carolina", "Virginia", "Colonial"],
    "R20": ["Midwest", "PADD 2", "Chicago", "Ohio", "Michigan", "Illinois", "Indiana", "Minnesota", "Oklahoma"],
    "R30": ["Gulf Coast", "PADD 3", "Texas", "Louisiana", "Houston"],
    "R40": ["Rocky Mountain", "PADD 4", "Colorado", "Utah", "Wyoming", "Montana", "Idaho"],
    "R50": ["West Coast", "PADD 5", "California", "Los Angeles", "Washington", "Oregon", "Nevada", "Arizona", "Hawaii", "Alaska", "CARB"],
}
FUEL_KEYWORDS = {
    "gasoline": ["gasoline", "RBOB", "octane", "motor fuel", "regular grade"],
    "diesel": ["diesel", "distillate", "ULSD", "heating oil"],
}
EAST_COAST = ["East Coast", "PADD 1", "Atlantic Coast"]
HEADERS = [("#", "h1"), ("##", "h2"), ("###", "h3"), ("####", "h4")]


def _pattern(words: list[str]) -> re.Pattern:
    return re.compile(r"\b(?:" + "|".join(re.escape(w) for w in words) + r")\b", re.I)


_REGION_RE = {code: _pattern(words) for code, words in REGION_KEYWORDS.items()}
_FUEL_RE = {fuel: _pattern(words) for fuel, words in FUEL_KEYWORDS.items()}
_EAST_RE = _pattern(EAST_COAST)


def tag_regions(text: str) -> list[str]:
    found = {code for code, rx in _REGION_RE.items() if rx.search(text)}
    if _EAST_RE.search(text):
        found |= {"R1X", "R1Y", "R1Z"}
    return sorted(found)


def tag_fuels(text: str) -> list[str]:
    return sorted(fuel for fuel, rx in _FUEL_RE.items() if rx.search(text))


def parse_date(value) -> datetime | None:
    if not value or str(value).strip().lower() in ("n/a", "none"):
        return None
    for fmt in ("%B %d, %Y", "%Y-%m-%d"):
        try:
            return datetime.strptime(str(value).strip(), fmt)
        except ValueError:
            pass
    return None


@dataclass
class Doc:
    source: str  # path relative to data/docs, e.g. "markets/tie-52459-....md"
    title: str
    namespace: str
    url: str
    publisher: str
    published: str | None  # ISO date, or None for undated reference pages
    tags: list[str] = field(default_factory=list)
    body: str = ""


@dataclass
class Chunk:
    id: str
    source: str
    chunk: int
    title: str
    section: str
    namespace: str
    url: str
    publisher: str
    published: str | None
    year: int | None
    regions: list[str]
    fuels: list[str]
    tags: list[str]
    text: str  # what gets embedded and shown as the cited passage: "title — section\n\nbody"
    tokens: int


def load_docs() -> list[Doc]:
    docs = []
    for path in sorted(DOCS_DIR.glob("*/*.md")):
        source = path.relative_to(DOCS_DIR).as_posix()
        post = frontmatter.load(path)
        body, tags = split_footer(post.content)
        published = parse_date(post.get("published")) or parse_date(find_last_updated(body))
        docs.append(Doc(
            source=source,
            title=TITLE_OVERRIDES.get(source, post["title"]),
            namespace=post["namespace"],
            url=post["source_url"],
            publisher=post.get("publisher", ""),
            published=published.date().isoformat() if published else None,
            tags=tags,
            body=clean_body(drop_title_heading(body)),
        ))
    return docs


def _sections(doc: Doc, enc, min_tokens: int) -> list[tuple[str, str]]:
    """Split on the document's headings; merge sections too short to stand alone into the next."""
    splitter = MarkdownHeaderTextSplitter(HEADERS, strip_headers=True)
    parts = []
    for d in splitter.split_text(doc.body):
        heads = [d.metadata[k] for k in ("h2", "h3", "h4") if k in d.metadata]
        parts.append((" › ".join(heads) or "Introduction", d.page_content.strip()))
    merged: list[tuple[str, str]] = []
    pending: tuple[str, str] | None = None
    for section, text in parts:
        if pending:
            section, text = f"{pending[0]}; {section}", f"{pending[1]}\n\n{text}"
            pending = None
        if len(enc.encode(text)) < min_tokens:
            pending = (section, text)
        else:
            merged.append((section, text))
    if pending:
        if merged:
            last_section, last_text = merged.pop()
            merged.append((f"{last_section}; {pending[0]}", f"{last_text}\n\n{pending[1]}"))
        else:
            merged.append(pending)
    return merged


def chunk_docs(docs: list[Doc], config: RagConfig = DEFAULT) -> list[Chunk]:
    enc = tiktoken.get_encoding(TOKEN_ENCODING)
    splitter = RecursiveCharacterTextSplitter.from_tiktoken_encoder(
        encoding_name=TOKEN_ENCODING, chunk_size=config.chunk_tokens, chunk_overlap=config.overlap_tokens
    )
    chunks = []
    for doc in docs:
        year = int(doc.published[:4]) if doc.published else None
        n = 0
        for section, text in _sections(doc, enc, config.min_section_tokens):
            for piece in splitter.split_text(text):
                full = f"{doc.title} — {section}\n\n{piece}"
                tag_text = f"{doc.title}\n{section}\n{piece}"
                chunks.append(Chunk(
                    id=f"{doc.source.removesuffix('.md')}#{n}",
                    source=doc.source, chunk=n, title=doc.title, section=section,
                    namespace=doc.namespace, url=doc.url, publisher=doc.publisher,
                    published=doc.published, year=year,
                    regions=tag_regions(tag_text), fuels=tag_fuels(tag_text) or tag_fuels(doc.title + " " + doc.body),
                    tags=doc.tags, text=full, tokens=len(enc.encode(full)),
                ))
                n += 1
    return chunks


def write_chunks(chunks: list[Chunk], config: RagConfig) -> None:
    config.chunks_file.parent.mkdir(parents=True, exist_ok=True)
    with config.chunks_file.open("w", encoding="utf-8") as f:
        for c in chunks:
            f.write(json.dumps(asdict(c), ensure_ascii=False) + "\n")


def print_stats(chunks: list[Chunk], config: RagConfig, show: int) -> None:
    print(f"config={config.name} chunk_tokens={config.chunk_tokens} overlap={config.overlap_tokens}")
    by_ns: dict[str, list[Chunk]] = {}
    for c in chunks:
        by_ns.setdefault(c.namespace, []).append(c)
    print(f"{'namespace':<12} {'docs':>4} {'chunks':>6} {'min':>4} {'median':>6} {'max':>4}")
    for ns, cs in sorted(by_ns.items()):
        toks = [c.tokens for c in cs]
        print(f"{ns:<12} {len({c.source for c in cs}):>4} {len(cs):>6} {min(toks):>4} "
              f"{int(statistics.median(toks)):>6} {max(toks):>4}")
    toks = [c.tokens for c in chunks]
    print(f"{'total':<12} {len({c.source for c in chunks}):>4} {len(chunks):>6} {min(toks):>4} "
          f"{int(statistics.median(toks)):>6} {max(toks):>4}   ({sum(toks):,} tokens to embed)")
    over = [c.id for c in chunks if c.tokens > 512]
    print(f"chunks over 512 tokens: {len(over)} {over[:5]}")
    print(f"undated chunks: {sum(c.year is None for c in chunks)}; "
          f"untagged region: {sum(not c.regions for c in chunks)}; untagged fuel: {sum(not c.fuels for c in chunks)}")
    for c in chunks[:: max(1, len(chunks) // show)][:show] if show else []:
        print(f"\n--- {c.id}  ({c.tokens} tokens, regions={c.regions}, fuels={c.fuels}, year={c.year})")
        print(c.text)


def _pinecone_metadata(c: Chunk) -> dict:
    """Pinecone rejects nulls, so optional fields are omitted when empty."""
    meta = {k: v for k, v in asdict(c).items() if k not in ("id", "tokens") and v not in (None, [])}
    return meta


def embed_and_upsert(chunks: list[Chunk], config: RagConfig, rebuild: bool) -> None:
    from langchain_openai import OpenAIEmbeddings
    from pinecone import Pinecone, ServerlessSpec

    settings = load_settings(config)
    embedder = OpenAIEmbeddings(
        model=settings["embed_model"],
        openai_api_base=OPENROUTER_BASE_URL,
        openai_api_key=settings["openrouter_api_key"],
        dimensions=config.embed_dimensions,
        check_embedding_ctx_length=False,  # send text, not token ids: OpenRouter expects strings
        chunk_size=config.embed_batch_size,
    )
    pc = Pinecone(api_key=settings["pinecone_api_key"])
    name = settings["pinecone_index"]
    if not pc.has_index(name):
        print(f"creating Pinecone index {name} ({config.embed_dimensions} dims, cosine, "
              f"{config.pinecone_cloud}/{config.pinecone_region})")
        pc.create_index(name=name, dimension=config.embed_dimensions, metric="cosine",
                        spec=ServerlessSpec(cloud=config.pinecone_cloud, region=config.pinecone_region))
    index = pc.Index(name)
    ns = config.pinecone_namespace

    if rebuild and ns in {n.name for n in index.list_namespaces()}:
        index.delete(delete_all=True, namespace=ns)
        print(f"cleared namespace {ns}")

    vectors = embedder.embed_documents([c.text for c in chunks])
    if len(vectors[0]) != config.embed_dimensions:
        raise RuntimeError(f"embedding has {len(vectors[0])} dims, index expects {config.embed_dimensions}")
    index.upsert(
        vectors=[{"id": c.id, "values": v, "metadata": _pinecone_metadata(c)} for c, v in zip(chunks, vectors)],
        namespace=ns, batch_size=100, show_progress=False,
    )

    # Re-ingesting replaces chunks by id; remove ids left over from a document that now has fewer chunks.
    keep = {c.id for c in chunks}
    stale = []
    for page in index.list(namespace=ns):
        ids = page.vectors if hasattr(page, "vectors") else page
        stale += [i for i in (getattr(v, "id", v) for v in ids) if i not in keep]
    if stale:
        index.delete(ids=stale, namespace=ns)
    print(f"upserted {len(chunks)} chunks to {name}/{ns}; removed {len(stale)} stale ids")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--config", default="default", choices=sorted(CONFIGS))
    ap.add_argument("--dry-run", action="store_true", help="chunk and print stats, no network")
    ap.add_argument("--rebuild", action="store_true", help="clear this config's Pinecone namespace first")
    ap.add_argument("--show", type=int, default=0, help="print N sample chunks")
    args = ap.parse_args()

    config = CONFIGS[args.config]
    chunks = chunk_docs(load_docs(), config)
    write_chunks(chunks, config)
    print_stats(chunks, config, args.show)
    print(f"wrote {config.chunks_file.relative_to(DOCS_DIR.parents[1])}")
    if not args.dry_run:
        embed_and_upsert(chunks, config, args.rebuild)


if __name__ == "__main__":
    main()
