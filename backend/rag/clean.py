"""Cleanup applied at ingest time. The saved documents in data/docs stay as published."""

import re

# Clearer titles where the page's own title says little about its content.
TITLE_OVERRIDES = {
    "methodology/eia-pump-price-components.md": "How EIA calculates the pump price components of gasoline and diesel",
}

_FOOTER = re.compile(r"\n\*\*Principal contributors?:\*\*.*?(?:\n\*\*Tags:\*\*[^\n]*\n([^\n]*))?\s*$", re.S)
_LAST_UPDATED = re.compile(r"^\*Last updated: (.+?)\.?\*\s*$", re.M)
_DID_YOU_KNOW = re.compile(r"^did\s*you\s*know\s*\n+\?\s*\n", re.M | re.I)
_LINK_LIST = re.compile(r"^Historical monthly pump data:\s*\n+(?:\* .+\n?)+", re.M)
_INFOGRAPHIC = re.compile(r"^Download image\s*\n(.*?)^Note:[^\n]*\n", re.S | re.M)
_PRICE_PAIR = re.compile(r"^([\d–-]+)\s*\naverage retail price\s*\n(\$[\d.]+)/gallon", re.M)
_BOLD_HEADING = re.compile(r"^\*\*([^*\n]{3,80})\*\*\s*$", re.M)


def split_footer(body: str) -> tuple[str, list[str]]:
    """Remove the Today in Energy 'Principal contributor' / 'Tags' footer; return the tags."""
    m = _FOOTER.search(body)
    if not m:
        return body, []
    tags = [t.strip() for t in (m.group(1) or "").split(",") if t.strip()]
    return body[: m.start()].rstrip() + "\n", tags


def find_last_updated(body: str) -> str | None:
    m = _LAST_UPDATED.search(body)
    return m.group(1) if m else None


def _infographic_to_sentence(m: re.Match) -> str:
    """Keep the unambiguous figures of an EIA 'What do we pay per gallon' graphic as one sentence.

    The graphic's percentage shares are dropped: in the page text their order does not match
    the labels, so they cannot be attributed to components reliably.
    """
    block = m.group(1)
    question = next((ln.strip() for ln in block.splitlines() if ln.strip().endswith("?")), "")
    subject = re.sub(r"^What do we pay per gallon of (retail )?", "", question).rstrip("?")
    pairs = _PRICE_PAIR.findall(block)
    if not subject or not pairs:
        return ""
    figures = "; ".join(f"{period} average {price} per gallon" for period, price in pairs)
    return f"Average retail price of {subject} (EIA Gasoline and Diesel Fuel Update): {figures}.\n\n"


def clean_body(body: str) -> str:
    body = _INFOGRAPHIC.sub(_infographic_to_sentence, body)
    body = _DID_YOU_KNOW.sub("", body)
    body = _LINK_LIST.sub("", body)
    body = _LAST_UPDATED.sub("", body)
    # Bold-only lines act as subheadings on Energy Explained pages; make them real headings.
    body = _BOLD_HEADING.sub(r"#### \1", body)
    body = re.sub(r"\n{3,}", "\n\n", body)
    return body.strip() + "\n"


def drop_title_heading(body: str) -> str:
    """The first H1 repeats the title, which every chunk already carries as a prefix."""
    return re.sub(r"\A\s*# [^\n]*\n", "", body, count=1)
