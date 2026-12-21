import type { Range, Streets } from 'precinct-lookup'

// How far apart two house numbers on one side of a street can be and still share a range. Past this, the gap is
// left out, so a number nobody lives at yet isn't promised a precinct from far away.
export const MAX_GAP = 100

// Each address once, with how many of the county's entries put it in each precinct. Most addresses have one entry;
// a building can have one per unit, and an address on a precinct line can show up in two.
export class Homes {
  private readonly counts = new Map<string, Map<string, number>>()

  add (zip: string, street: string, number: number, precinct: string): void {
    const key = JSON.stringify([zip, street, number])
    const precincts = this.counts.get(key) ?? new Map<string, number>()
    precincts.set(precinct, (precincts.get(precinct) ?? 0) + 1)
    this.counts.set(key, precincts)
  }

  // [zip, street, number, precincts with the most entries first] for each address.
  * entries (): Generator<[string, string, number, string[]]> {
    for (const [key, precincts] of this.counts) {
      const [zip, street, number] = JSON.parse(key) as [string, string, number]
      yield [zip, street, number, [...precincts].sort((a, b) => b[1] - a[1]).map(([precinct]) => precinct)]
    }
  }
}

// The ranges for each zipcode: {zip: {street: [[low, high, precinct], ...]}}.
//
// One side of a street is its odd numbers or its even numbers. Walking each side in order, a range grows while the
// next number is in the same precinct and within MAX_GAP; anything else starts a new one. An address in two
// precincts gets a range of its own naming both, [n, n, precinct, other], and the lookup says it may be in either.
export function toRanges (homes: Homes): Map<string, Streets> {
  const sides = new Map<string, Array<[number, string[]]>>()
  for (const [zip, street, number, precincts] of homes.entries()) {
    const side = JSON.stringify([zip, street, number % 2])
    sides.set(side, [...(sides.get(side) ?? []), [number, precincts.slice(0, 2)]])
  }
  const byZip = new Map<string, Streets>()
  for (const [side, numbers] of [...sides].sort(([a], [b]) => a < b ? -1 : 1)) {
    const [zip, street] = JSON.parse(side) as [string, string]
    const streets = byZip.get(zip) ?? {}
    const ranges: Range[] = streets[street] ?? []
    let open: Range | undefined
    for (const [number, precincts] of numbers.sort(([a], [b]) => a - b)) {
      if (precincts.length === 2) {
        ranges.push([number, number, precincts[0], precincts[1]])
        open = undefined
      } else if (open && open[2] === precincts[0] && number - open[1] <= MAX_GAP) {
        open[1] = number
      } else {
        open = [number, number, precincts[0]]
        ranges.push(open)
      }
    }
    streets[street] = ranges.sort((a, b) => a[0] - b[0])
    byZip.set(zip, streets)
  }
  return byZip
}
