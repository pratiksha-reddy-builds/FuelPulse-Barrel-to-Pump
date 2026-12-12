// Plain-English definitions shared by the Fuel 101 glossary and inline <Term> tooltips.

export interface GlossaryEntry {
  key: string
  term: string
  body: string
}

export const GLOSSARY: GlossaryEntry[] = [
  { key: 'barrel', term: 'Barrel (bbl)', body: 'The unit crude oil trades in: 42 U.S. gallons. Divide a $/bbl price by 42 to compare it with pump prices: $84/bbl is $2.00/gal.' },
  { key: 'wti', term: 'WTI', body: 'West Texas Intermediate, the main U.S. crude oil benchmark, delivered at Cushing, Oklahoma.' },
  { key: 'brent', term: 'Brent', body: 'The international crude benchmark from the North Sea. Coastal U.S. refiners often buy crude priced off Brent rather than WTI.' },
  { key: 'refining', term: 'Refining margin', body: 'What a refinery earns for turning crude into fuel. In this app: the wholesale spot price of the fuel minus the cost of the crude in it.' },
  { key: 'crack', term: 'Crack spread', body: 'Industry shorthand for refining margin. The 3:2:1 crack spread assumes 3 barrels of crude make 2 of gasoline and 1 of diesel.' },
  { key: 'spot', term: 'Spot price', body: 'The wholesale price for fuel bought for immediate delivery at a major hub such as New York Harbor, the Gulf Coast or Los Angeles.' },
  { key: 'rack', term: 'Rack price', body: 'The wholesale price at a fuel terminal’s loading rack, where tanker trucks fill up. It is the station’s cost before freight, its own margin and taxes.' },
  { key: 'terminal', term: 'Terminal', body: 'A storage facility, fed by pipeline, barge or tanker, where fuel is held, blended and loaded onto trucks for delivery to stations.' },
  { key: 'distribution', term: 'Distribution & marketing', body: 'Everything between the wholesale hub and your tank: pipelines, terminals, trucking, the station’s margin and card fees.' },
  { key: 'padd', term: 'PADD', body: 'Petroleum Administration for Defense Districts: the seven U.S. regions EIA uses to report fuel supply and prices. They date from World War II.' },
  { key: 'rbob', term: 'RBOB', body: 'Reformulated Blendstock for Oxygenate Blending: wholesale gasoline before ethanol is added at the terminal. It is what gasoline futures trade.' },
  { key: 'ulsd', term: 'ULSD', body: 'Ultra-low sulfur diesel, the standard on-road diesel in the U.S. since 2006 (no more than 15 parts per million of sulfur).' },
  { key: 'carb', term: 'CARB gasoline', body: 'California’s cleaner-burning gasoline blend. Few refineries make it, so California can’t easily import fuel when supply is short.' },
  { key: 'rvp', term: 'RVP', body: 'Reid vapor pressure, how easily gasoline evaporates. Summer gasoline must have lower RVP to limit smog, which makes it costlier to refine.' },
  { key: 'excise', term: 'Excise tax', body: 'A fixed tax per gallon, not a percentage. Federal: 18.4¢ on gasoline and 24.4¢ on diesel; states add their own.' },
  { key: 'rockets', term: 'Rockets & feathers', body: 'The pattern where pump prices shoot up quickly when crude rises but drift down slowly when it falls.' },
  { key: 'eia', term: 'EIA', body: 'U.S. Energy Information Administration, the federal agency that surveys stations every Monday and publishes the weekly retail prices used here.' },
]

export const GLOSSARY_BY_KEY = Object.fromEntries(GLOSSARY.map((g) => [g.key, g])) as Record<string, GlossaryEntry>
