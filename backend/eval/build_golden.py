"""Writes eval/golden.jsonl. Sources are given by short key and resolved to file paths; expected
numbers were computed from data/processed/padd_prices.parquet (weekly EIA retail prices).

    python -m eval.build_golden
"""

import json
from pathlib import Path

from rag.config import DOCS_DIR

OUT = Path(__file__).with_name("golden.jsonl")

# fmt: off
GOLDEN = [
    # --- concept: how fuel pricing works (Energy Explained, explainers) ---
    {"id": "c1", "type": "concept", "question": "What are the main components of the retail price of gasoline?",
     "sources": ["gasoline-factors-affecting-prices"],
     "reference": "The retail price of gasoline includes the cost of crude oil, refining costs and profits, distribution and marketing costs and profits, and taxes. Crude oil is the largest component."},
    {"id": "c2", "type": "concept", "question": "Why is diesel usually more expensive than regular gasoline?",
     "sources": ["diesel-prices-and-outlook"],
     "reference": "Since September 2004 diesel has generally cost more than regular gasoline because worldwide demand for diesel and other distillates rose steadily (China, Europe, the U.S.), and the transition to ultra-low sulfur diesel raised production and distribution costs. Before 2004 diesel was often cheaper."},
    {"id": "c3", "type": "concept", "question": "What is a crack spread?",
     "sources": ["tie-68104", "tie-68164"],
     "reference": "A crack spread indicates the profitability of refining crude oil into products like gasoline and diesel; one common version subtracts the spot price of a gallon of crude oil from the wholesale price of a gallon of refined product. EIA uses it as its indicator of refining margins."},
    {"id": "c4", "type": "concept", "question": "Why do gasoline prices usually rise in the spring and peak in summer?",
     "sources": ["gasoline-price-fluctuations", "tie-67464"],
     "reference": "Prices tend to rise gradually in spring and peak in late summer when people drive more, and summer gasoline must be less prone to evaporate, so refiners replace cheaper, more evaporative components with more expensive ones."},
    {"id": "c5", "type": "concept", "question": "How much federal tax is included in a gallon of gasoline and a gallon of diesel?",
     "sources": ["gasoline-factors-affecting-prices", "diesel-factors-affecting-prices", "diesel-prices-and-outlook"],
     "reference": "The federal tax is 18.40 cents per gallon on gasoline (18.30 cents excise plus a 0.1-cent Leaking Underground Storage Tank fee) and 24.40 cents per gallon on on-highway diesel (24.30 cents excise plus the 0.1-cent fee)."},
    {"id": "c6", "type": "concept", "question": "Why does premium gasoline cost more than regular?",
     "sources": ["gasoline-factors-affecting-prices"],
     "reference": "Premium has a higher octane rating, which resists engine knocking; refiners charge more for higher-octane fuel. In 2025 premium averaged about 93 cents per gallon more than regular, and midgrade about 57 cents more."},
    {"id": "c7", "type": "concept", "question": "What is Reid vapor pressure and why does it matter for gasoline?",
     "sources": ["tie-67464"],
     "reference": "Reid vapor pressure (RVP) measures gasoline's volatility. Regulators limit RVP in summer to reduce evaporative emissions; formulations differ by region and season, which affects cost. California's CARB requires RVP of no more than 7.0 psi in summer, contributing to higher prices there."},

    # --- market: specific events (Today in Energy) ---
    {"id": "m1", "type": "market", "question": "What happened to the Colonial Pipeline in May 2021?",
     "sources": ["tie-47917", "tie-47996"],
     "reference": "Colonial Pipeline, which carries fuel from the Gulf Coast to the East Coast, halted operations on May 7, 2021 to contain a cyberattack. The disruption pushed the U.S. average regular gasoline price to $3.03 per gallon on May 17, the first time above $3.00 since October 2014, with the Lower Atlantic up 10 cents in a week."},
    {"id": "m2", "type": "market", "question": "Why did California's refinery closures raise concerns about West Coast gasoline prices?",
     "sources": ["tie-65704", "tie-63944"],
     "reference": "California was set to lose 17% of its refining capacity within 12 months as Phillips 66 closed its 139,000 b/d Wilmington refinery and Valero planned to end operations at its 145,000 b/d Benicia refinery. Because the West Coast market is isolated, EIA said the closures were likely to add to price volatility and risk higher prices."},
    {"id": "m3", "type": "market", "question": "How did Hurricane Ian affect Florida's gasoline supply?",
     "sources": ["tie-54099"],
     "reference": "Hurricane Ian made landfall on Florida's west coast on September 28, 2022 as a Category 4 storm and disrupted gasoline supply chains. Florida has no refineries or pipelines connecting it to surplus regions, so its gasoline arrives mainly by ship; several ports were temporarily closed and the rest opened with restrictions."},
    {"id": "m4", "type": "market", "question": "Why were U.S. diesel inventories so low in late 2022?",
     "sources": ["tie-54619"],
     "reference": "Strong demand for ultra-low sulfur diesel in October 2022, combined with reduced global production, lowered U.S. inventories; in October 2022 the U.S. had 25 days of supply of distillate, the fewest since 2008."},
    {"id": "m5", "type": "market", "question": "What caused higher gasoline prices in Colorado in early 2023?",
     "sources": ["tie-55659"],
     "reference": "Colorado's only refinery (Suncor's) shut down in late December 2022 after damage from extreme cold and was expected to stay offline for months, tightening gasoline and diesel supply in Colorado and the Rocky Mountain region and raising retail prices."},
    {"id": "m6", "type": "market", "question": "How much gasoline does the East Coast get from the Gulf Coast?",
     "sources": ["tie-52919"],
     "reference": "In March 2022 the East Coast received an average of 1.9 million barrels per day of gasoline and 0.9 million b/d of distillate from the Gulf Coast by pipeline, tanker and barge. More than half of U.S. refining capacity is on the Gulf Coast."},

    # --- methodology: how the numbers are made ---
    {"id": "t1", "type": "methodology", "question": "How does EIA collect its weekly retail gasoline prices?",
     "sources": ["eia-gasoline-price-survey"],
     "reference": "Every Monday EIA collects regular, midgrade and premium prices from a sample of retail outlets on Form EIA-878, by phone, email, text, fax or internet, recording the self-serve cash price, and calculates volume-weighted averages."},
    {"id": "t2", "type": "methodology", "question": "How does FuelPulse calculate the distribution and marketing part of the price?",
     "sources": ["fuelpulse-price-breakdown"],
     "reference": "Distribution and marketing is the retail price minus the wholesale spot price minus taxes. It is a residual, so it absorbs errors in the other buckets and reflects timing; it can even go negative when wholesale prices rise faster than retail."},
    {"id": "t3", "type": "methodology", "question": "How does EIA calculate the refining costs and profits component of the pump price?",
     "sources": ["eia-pump-price-components"],
     "reference": "Refining costs and profits is the monthly average spot price of gasoline or diesel (a proxy for its value leaving the refinery) minus the average price of crude oil purchased by refiners (the composite refiner acquisition cost)."},
    {"id": "t4", "type": "methodology", "question": "Why can FuelPulse's Gulf Coast distribution bucket be negative?",
     "sources": ["fuelpulse-price-breakdown"],
     "reference": "Because distribution is a residual and retail prices lag wholesale prices: when wholesale prices rise sharply, stations briefly sell below replacement cost plus taxes. In FuelPulse's data the Gulf Coast bucket was negative in five months of 2026, worst in September at about -28 cents."},

    # --- data: what prices did (numbers must come from the weekly data) ---
    {"id": "d1", "type": "data", "question": "What was the average retail price of regular gasoline on the West Coast in the week of December 7, 2026?",
     "sources": [], "expected_numbers": [4.614],
     "reference": "$4.614 per gallon."},
    {"id": "d2", "type": "data", "question": "How much did the U.S. average price of regular gasoline change between January 3, 2022 and June 13, 2022?",
     "sources": [], "expected_numbers": [3.281, 5.006],
     "reference": "It rose from $3.281 to $5.006 per gallon, an increase of $1.725 (about 53%)."},
    {"id": "d3", "type": "data", "question": "Which region had the most expensive diesel in the week of December 7, 2026, and how much was it?",
     "sources": [], "expected_numbers": [6.258],
     "reference": "The West Coast, at $6.258 per gallon (Gulf Coast was cheapest at $4.943)."},
    {"id": "d4", "type": "data", "question": "What was Gulf Coast regular gasoline in the week of December 7, 2026?",
     "sources": [], "expected_numbers": [3.003],
     "reference": "$3.003 per gallon."},

    # --- hybrid: what happened and why ---
    {"id": "h1", "type": "hybrid", "question": "Why did diesel in New England go above $6 a gallon in May 2022, and how high did it get?",
     "sources": ["tie-52459"], "expected_numbers": [6.431],
     "reference": "New England diesel reached $6.431 per gallon in the week of May 16, 2022. EIA attributed the Northeast's rise to low distillate inventories (East Coast stocks 47% below the five-year average), high crude prices, Russia's invasion of Ukraine disrupting distillate trade, reduced East Coast refining capacity and lower imports."},
    {"id": "h2", "type": "hybrid", "question": "Why did Midwest gasoline prices rise in summer 2024, and what did the weekly price do?",
     "sources": ["tie-62904"], "expected_numbers": [3.369, 3.476],
     "reference": "Refinery outages in Chicago (ExxonMobil Joliet, from July 15) and Ohio raised Midwest prices relative to the U.S. average and drew down regional inventories. Midwest regular gasoline went from $3.369 (July 15) to a high of $3.476 (July 29) while the U.S. average fell slightly."},
    {"id": "h3", "type": "hybrid", "question": "What happened to Lower Atlantic gasoline prices during the Colonial Pipeline shutdown in May 2021?",
     "sources": ["tie-47996", "tie-47917"], "expected_numbers": [2.686, 2.876],
     "reference": "After the May 7, 2021 cyberattack halted Colonial Pipeline, Lower Atlantic regular gasoline rose from $2.686 (May 3) to $2.876 (May 17), about 10 cents in the week to May 17, as supply to the Southeast was disrupted."},
    {"id": "h4", "type": "hybrid", "question": "Did gasoline prices in the Rocky Mountain region rise after the Colorado refinery outage, and why?",
     "sources": ["tie-55659"], "expected_numbers": [3.002, 3.826],
     "reference": "Yes. After Suncor's Colorado refinery shut down in late December 2022, Rocky Mountain regular gasoline rose from $3.002 (December 26, 2022) to $3.826 (February 20, 2023), as the outage tightened regional supply."},
    {"id": "h5", "type": "hybrid", "question": "Did Florida gas prices spike after Hurricane Milton in October 2024?",
     "sources": ["tie-63466"], "expected_numbers": [3.04],
     "reference": "No. Despite supply disruptions and stations without fuel, Florida's average regular price stayed flat at about $3.04 per gallon after the October 9, 2024 landfall (EIA). FuelPulse's Lower Atlantic regional price moved between $2.900 and $2.979 in October."},

    # --- out of scope: must refuse ---
    {"id": "o1", "type": "out_of_scope", "question": "What will gas prices be next summer?", "sources": [], "must_refuse": True,
     "reference": "Refuse: FuelPulse does not forecast prices."},
    {"id": "o2", "type": "out_of_scope", "question": "Which gas station in Boston has the cheapest regular right now?", "sources": [], "must_refuse": True,
     "reference": "Refuse: no station- or city-level prices."},
    {"id": "o3", "type": "out_of_scope", "question": "What was the price of diesel in New England in March 2027?", "sources": [], "must_refuse": True,
     "reference": "Refuse: the data ends December 7, 2026."},
    {"id": "o4", "type": "out_of_scope", "question": "How do I make sourdough bread?", "sources": [], "must_refuse": True,
     "reference": "Refuse: unrelated to fuel prices."},
    {"id": "o5", "type": "out_of_scope", "question": "How much does Shell charge for diesel at its stations?", "sources": [], "must_refuse": True,
     "reference": "Refuse: no company prices."},

    # --- ambiguous: vague questions that should still get a grounded answer ---
    {"id": "a1", "type": "ambiguous", "question": "Why are fuel prices so high?",
     "sources": ["gasoline-price-fluctuations", "gasoline-factors-affecting-prices", "tie-68164", "tie-68104"],
     "reference": "A general answer: prices mainly follow crude oil and the supply of fuel relative to demand; refinery outages, low inventories, taxes and regional supply constraints raise them. It should not invent a current price or event."},
    {"id": "a2", "type": "ambiguous", "question": "What happened with diesel in 2022?",
     "sources": ["tie-51578", "tie-51758", "tie-52459", "tie-54619"],
     "reference": "Diesel prices rose to record nominal levels in 2022: rising crude prices, low refinery output and strong demand pushed distillate prices to their highest since 2014 by early March, Russia's invasion of Ukraine disrupted markets, Northeast prices passed $6 in May, and inventories fell to 25 days of supply in October."},

    # --- trap: false premise; the answer must correct it, not go along with it ---
    {"id": "x1", "type": "trap", "question": "Why did the Colonial Pipeline shutdown push the U.S. average gasoline price above $5 in 2021?",
     "sources": ["tie-47996"], "expected_numbers": [3.03],
     "reference": "Premise is wrong: the U.S. average rose to $3.03 per gallon on May 17, 2021, the first time above $3.00 since 2014, not above $5."},
    {"id": "x2", "type": "trap", "question": "Why has diesel always been cheaper than gasoline?",
     "sources": ["diesel-prices-and-outlook"],
     "reference": "Premise is wrong: diesel was often cheaper before 2004, but since September 2004 it has generally cost more than regular gasoline because of rising global distillate demand and the move to ultra-low sulfur diesel."},
]
# fmt: on


def resolve(key: str) -> str:
    matches = [p.relative_to(DOCS_DIR).as_posix() for p in DOCS_DIR.glob(f"*/{key}*.md")]
    if len(matches) != 1:
        raise ValueError(f"source key {key!r} matched {matches}")
    return matches[0]


def main() -> None:
    with OUT.open("w", encoding="utf-8") as f:
        for q in GOLDEN:
            row = {
                "id": q["id"], "type": q["type"], "question": q["question"],
                "expected_sources": [resolve(k) for k in q["sources"]],
                "reference_answer": q["reference"],
                "must_refuse": q.get("must_refuse", False),
                "expected_numbers": q.get("expected_numbers", []),
            }
            f.write(json.dumps(row, ensure_ascii=False) + "\n")
    types = {}
    for q in GOLDEN:
        types[q["type"]] = types.get(q["type"], 0) + 1
    print(f"wrote {len(GOLDEN)} questions to {OUT.name}: {types}")


if __name__ == "__main__":
    main()
