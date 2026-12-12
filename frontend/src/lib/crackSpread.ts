import { GALLONS_PER_BARREL } from './buildAGallon'

// 3:2:1 crack spread in $/bbl: 3 bbl crude -> 2 bbl gasoline + 1 bbl distillate.
export function crackSpread321(wtiPerBarrel: number, rbobPerGallon: number, ulsdPerGallon: number) {
  const gasolineBarrels = 2 * rbobPerGallon * GALLONS_PER_BARREL
  const distillateBarrel = ulsdPerGallon * GALLONS_PER_BARREL
  const perBarrel = (gasolineBarrels + distillateBarrel - 3 * wtiPerBarrel) / 3
  return { gasolineBarrels, distillateBarrel, perBarrel, perGallon: perBarrel / GALLONS_PER_BARREL }
}
