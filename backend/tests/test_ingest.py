"""Ingestion tests: cleaning, chunking and tagging on the real corpus. No network or keys."""

import pytest

from rag.clean import clean_body, split_footer
from rag.config import DEFAULT, RagConfig
from rag.ingest import _pinecone_metadata, chunk_docs, load_docs, tag_fuels, tag_regions

BOILERPLATE = ("Principal contributor", "**Tags:**", "Download image", "did youknow", "Historical monthly pump data")


@pytest.fixture(scope="module")
def docs():
    return load_docs()


@pytest.fixture(scope="module")
def chunks(docs):
    return chunk_docs(docs)


def test_footer_removed_and_tags_kept():
    body = "Text.\n\n**Principal contributor:** A Person\n\n**Tags:** \nprices, diesel, Northeast\n"
    cleaned, tags = split_footer(body)
    assert cleaned.strip() == "Text."
    assert tags == ["prices", "diesel", "Northeast"]


def test_infographic_becomes_one_sentence():
    body = (
        "Intro.\n\nDownload image\n\nWhat do we pay per gallon of retail regular grade gasoline?\n2016–2025\n"
        "average retail price\n$2.89/gallon\n\n2025\naverage retail price\n$3.10/gallon\n\ncrude oil\n\n51.7%\n\n"
        "Data source: EIA\nNote: Prices are nominal.\n\nAfter."
    )
    cleaned = clean_body(body)
    assert "regular grade gasoline" in cleaned and "$2.89" in cleaned and "$3.10" in cleaned
    assert "Download image" not in cleaned and "51.7%" not in cleaned and "After." in cleaned


def test_corpus_loads_all_docs(docs):
    assert len(docs) == 31
    assert {d.namespace for d in docs} == {"concepts", "markets", "methodology"}


def test_no_boilerplate_in_chunks(chunks):
    for c in chunks:
        for phrase in BOILERPLATE:
            assert phrase not in c.text, (c.id, phrase)


def test_chunks_within_size_and_prefixed(chunks):
    assert all(c.tokens <= 512 for c in chunks)
    assert all(c.text.startswith(f"{c.title} — {c.section}\n\n") for c in chunks)


def test_every_doc_has_chunks_with_sequential_ids(docs, chunks):
    for d in docs:
        ids = [c.chunk for c in chunks if c.source == d.source]
        assert ids == list(range(len(ids))), d.source


def test_ids_are_deterministic(docs, chunks):
    again = chunk_docs(docs)
    assert [c.id for c in again] == [c.id for c in chunks]
    assert [c.text for c in again] == [c.text for c in chunks]


def test_chunk_size_config_changes_output(docs):
    small = chunk_docs(docs, RagConfig(chunk_tokens=200))
    assert len(small) > len(chunk_docs(docs, DEFAULT))
    assert max(c.tokens for c in small) < 300


def test_title_override_and_last_updated_date(chunks):
    pump = next(c for c in chunks if c.source == "methodology/eia-pump-price-components.md")
    assert pump.title.startswith("How EIA calculates")
    fluct = next(c for c in chunks if c.source == "concepts/gasoline-price-fluctuations.md")
    assert fluct.published == "2024-09-06" and fluct.year == 2024


def test_region_and_fuel_tags():
    assert tag_regions("New England has no refineries") == ["R1X"]
    assert tag_regions("prices on the East Coast") == ["R1X", "R1Y", "R1Z"]
    assert tag_regions("California's CARB gasoline") == ["R50"]
    assert tag_fuels("ultra-low sulfur diesel (ULSD)") == ["diesel"]
    assert tag_fuels("crude oil only") == []


def test_known_documents_are_tagged(chunks):
    colonial = [c for c in chunks if "colonial" in c.source]
    assert any("R1Z" in c.regions for c in colonial)
    diesel_6 = [c for c in chunks if "tie-52459" in c.source]
    assert all("diesel" in c.fuels for c in diesel_6) and all(c.year == 2022 for c in diesel_6)


def test_pinecone_metadata_has_no_nulls(chunks):
    for c in chunks:
        meta = _pinecone_metadata(c)
        assert None not in meta.values() and [] not in meta.values()
        assert "text" in meta and "source" in meta
