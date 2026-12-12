// Pure pump-price math for the Build-a-Gallon widget. Kept UI-free so it
// can be mirrored 1:1 in backend/core/metrics.py.

export const GALLONS_PER_BARREL = 42
export const FEDERAL_GAS_TAX = 0.184 // $/gal, unchanged since 1993

export interface StateTaxTier {
  key: string
  label: string
  example: string
  perGallon: number
}

// Illustrative tiers, not a per-state table — real state taxes change yearly.
export const STATE_TAX_TIERS: StateTaxTier[] = [
  { key: 'low', label: 'Low', example: 'e.g. Texas ($0.20)', perGallon: 0.2 },
  { key: 'moderate', label: 'Moderate', example: 'e.g. Massachusetts ($0.24) + fees', perGallon: 0.3 },
  { key: 'high', label: 'High', example: 'e.g. Pennsylvania-type', perGallon: 0.55 },
  { key: 'very_high', label: 'Very high', example: 'e.g. California incl. fees', perGallon: 0.75 },
]

export interface GallonInputs {
  wtiPerBarrel: number
  refiningMargin: number // $/gal
  distributionMargin: number // $/gal, distribution + retail marketing
  stateTax: number // $/gal
}

export interface GallonBucket {
  key: 'crude' | 'refining' | 'distribution' | 'taxes'
  label: string
  dollars: number
  share: number
}

export function buildAGallon(inputs: GallonInputs) {
  const crude = inputs.wtiPerBarrel / GALLONS_PER_BARREL
  const taxes = FEDERAL_GAS_TAX + inputs.stateTax
  const pumpPrice = crude + inputs.refiningMargin + inputs.distributionMargin + taxes

  const raw: Omit<GallonBucket, 'share'>[] = [
    { key: 'crude', label: 'Crude oil', dollars: crude },
    { key: 'refining', label: 'Refining margin', dollars: inputs.refiningMargin },
    { key: 'distribution', label: 'Distribution & marketing', dollars: inputs.distributionMargin },
    { key: 'taxes', label: 'Federal + state taxes', dollars: taxes },
  ]

  return {
    pumpPrice,
    preTaxPrice: pumpPrice - taxes,
    buckets: raw.map((b) => ({ ...b, share: b.dollars / pumpPrice })),
  }
}
