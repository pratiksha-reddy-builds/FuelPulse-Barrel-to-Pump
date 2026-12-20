"""One-time fetch of the EIA documents behind the Ask FuelPulse knowledge base.

Downloads a fixed list of public-domain EIA pages (no crawling), keeps only the
article body, and saves each as markdown with source metadata in front matter:

    backend/data/docs/<namespace>/<slug>.md

Usage (from backend/):
    .venv/bin/python scripts/fetch_docs.py [--force]

Behind a TLS-inspecting proxy, set SSL_CERT_FILE=<path to the proxy's CA bundle>.
"""

from __future__ import annotations

import argparse
import datetime as dt
import os
import re
import ssl
import sys
import time
import urllib.request
from pathlib import Path

from bs4 import BeautifulSoup
from markdownify import markdownify

DOCS_DIR = Path(__file__).resolve().parents[1] / "data" / "docs"
USER_AGENT = "Mozilla/5.0 (FuelPulse capstone; one-time document fetch)"
DELAY_SECONDS = 3

EE = "https://www.eia.gov/energyexplained"
TIE = "https://www.eia.gov/todayinenergy/detail.php?id="
GASDIESEL = "https://www.eia.gov/petroleum/gasdiesel"

# (namespace, slug, url). Today in Energy slugs get the article title appended.
MANIFEST: list[tuple[str, str, str]] = [
    # concepts: how fuel pricing works
    ("concepts", "gasoline-factors-affecting-prices", f"{EE}/gasoline/factors-affecting-gasoline-prices.php"),
    ("concepts", "gasoline-price-fluctuations", f"{EE}/gasoline/price-fluctuations.php"),
    ("concepts", "gasoline-regional-price-differences", f"{EE}/gasoline/regional-price-differences.php"),
    ("concepts", "diesel-factors-affecting-prices", f"{EE}/diesel-fuel/factors-affecting-diesel-prices.php"),
    ("concepts", "diesel-prices-and-outlook", f"{EE}/diesel-fuel/prices-and-outlook.php"),
    ("concepts", "tie-68164", f"{TIE}68164"),  # What goes into diesel prices?
    ("concepts", "tie-67464", f"{TIE}67464"),  # Understanding U.S. motor gasoline formulations
    ("concepts", "tie-67165", f"{TIE}67165"),  # State taxes and fees on gasoline
    # markets: what happened and why, 2021-2026
    ("markets", "tie-47917", f"{TIE}47917"),  # Colonial Pipeline shutdown, May 2021
    ("markets", "tie-47996", f"{TIE}47996"),  # Gasoline above $3 after Colonial
    ("markets", "tie-51578", f"{TIE}51578"),  # Distillate prices highest since 2014
    ("markets", "tie-51758", f"{TIE}51758"),  # March 14, 2022 price peak
    ("markets", "tie-52459", f"{TIE}52459"),  # Northeast diesel over $6
    ("markets", "tie-52919", f"{TIE}52919"),  # Gulf Coast to East Coast product flows
    ("markets", "tie-54099", f"{TIE}54099"),  # Hurricane Ian and Florida supply
    ("markets", "tie-54619", f"{TIE}54619"),  # Tight diesel inventories, winter 2022
    ("markets", "tie-55659", f"{TIE}55659"),  # Colorado refinery outage, Rocky Mountain prices
    ("markets", "tie-56861", f"{TIE}56861"),  # Diesel back below pre-invasion prices
    ("markets", "tie-62904", f"{TIE}62904"),  # Midwest refinery outages
    ("markets", "tie-63466", f"{TIE}63466"),  # Hurricane Milton and Florida prices
    ("markets", "tie-63944", f"{TIE}63944"),  # California law and refinery closure
    ("markets", "tie-65184", f"{TIE}65184"),  # Why California pays more
    ("markets", "tie-65704", f"{TIE}65704"),  # West Coast refinery closures
    ("markets", "tie-68104", f"{TIE}68104"),  # Crack spreads and crude lift pump prices, 2026
    # methodology: where EIA's price numbers come from
    ("methodology", "eia-gasoline-price-survey", f"{GASDIESEL}/gas_methodology.php"),
    ("methodology", "eia-diesel-price-survey", f"{GASDIESEL}/diesel_methodology.php"),
    ("methodology", "eia-pump-price-components", f"{GASDIESEL}/pump_methodology.php"),
]

# Article body containers, in the order tried: Today in Energy, Energy Explained, data pages.
BODY_SELECTORS = [".tie-article", ".article-content", "div.article"]
# Chart images and their data-source captions (often third-party data) are dropped; text is EIA's.
DROP_SELECTORS = ["img", "figure", "script", "style", ".source", ".article-type", "hr", "h1"]


def fetch(url: str, context: ssl.SSLContext) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, context=context, timeout=30) as resp:
        return resp.read().decode("utf-8", errors="replace")


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")[:60]


def to_markdown(html: str) -> tuple[str, str, str | None]:
    """Return (title, markdown body, published date) for one EIA page."""
    soup = BeautifulSoup(html, "html.parser")
    body = next((soup.select_one(s) for s in BODY_SELECTORS if soup.select_one(s)), None)
    if body is None:
        raise ValueError("no article body found")

    h1 = body.select_one("h1")
    title = h1.get_text(" ", strip=True) if h1 else soup.title.get_text(strip=True).split(" - ")[0]
    date = body.select_one("span.date")
    published = date.get_text(strip=True) if date else None
    if date:
        date.decompose()
    for sel in DROP_SELECTORS:
        for el in body.select(sel):
            el.decompose()

    text = markdownify(str(body), heading_style="ATX", strip=["a"])
    return title, clean_markdown(text), published


def clean_markdown(text: str) -> str:
    """Remove link leftovers and duplicate divider rows that nested HTML tables produce."""
    lines: list[str] = []
    for line in text.splitlines():
        stripped = line.strip()
        if stripped in {"Top", "Click to enlarge"}:
            continue
        is_divider = re.fullmatch(r"\|( --- \|)+", stripped) is not None
        # A divider is only valid directly under a table's header row.
        if is_divider and len(lines) >= 2 and lines[-2].lstrip().startswith("|"):
            continue
        lines.append(line)
    return re.sub(r"\n{3,}", "\n\n", "\n".join(lines)).strip()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--force", action="store_true", help="re-download files that already exist")
    args = parser.parse_args()

    context = ssl.create_default_context(cafile=os.environ.get("SSL_CERT_FILE"))
    today = dt.date.today().isoformat()
    failures = 0

    for namespace, slug, url in MANIFEST:
        out_dir = DOCS_DIR / namespace
        out_dir.mkdir(parents=True, exist_ok=True)
        existing = list(out_dir.glob(f"{slug}*.md"))
        if existing and not args.force:
            print(f"skip  {existing[0].relative_to(DOCS_DIR)}")
            continue
        try:
            title, body, published = to_markdown(fetch(url, context))
        except Exception as exc:  # keep going; report at the end
            print(f"FAIL  {url}: {exc}", file=sys.stderr)
            failures += 1
            continue

        name = f"{slug}-{slugify(title)}" if slug.startswith("tie-") else slug
        front = [
            "---",
            f'title: "{title.replace(chr(34), chr(39))}"',
            f"namespace: {namespace}",
            f"source_url: {url}",
            "publisher: U.S. Energy Information Administration (EIA)",
            f"published: {published or 'n/a'}",
            f"retrieved: {today}",
            "license: Public domain (U.S. Government work)",
            "---",
            "",
            f"# {title}",
            "",
        ]
        path = out_dir / f"{name}.md"
        path.write_text("\n".join(front) + body + "\n", encoding="utf-8")
        print(f"saved {path.relative_to(DOCS_DIR)} ({len(body.split())} words)")
        time.sleep(DELAY_SECONDS)

    print(f"\n{len(MANIFEST) - failures}/{len(MANIFEST)} documents in {DOCS_DIR}")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
