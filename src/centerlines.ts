import type { Feature, Point, Position } from 'geojson'
import type { Features } from './build.ts'
import { houseNumbers } from './list.ts'
import type { Address, County, Properties } from './county.ts'

// How far a house is set back from the middle of its road, in meters. It only has to be enough to land on the right
// side of a road that divides two precincts.
export const SETBACK = 12

const METERS = 111_320

export type House = Feature<Point | null, Address & Properties>

// Every house number along a county's roads, each with an estimated location: spaced evenly along its block, on its own
// side of the road. It's how a map finds an address that has no point of its own.
//
// House numbers run the way the road is drawn, so a side can count down as well as up. A number that belongs to two
// blocks comes out twice, once in each place, and the build then names both precincts if they differ.
export function * housesAlong (roads: Features, sides: NonNullable<County['addresses']['sides']>): Generator<House> {
  for (const { properties, geometry } of roads) {
    const line = geometry?.type === 'LineString' ? geometry.coordinates : geometry?.type === 'MultiLineString' ? geometry.coordinates.flat() : []
    const found = sides(properties)
    for (const side of ['left', 'right'] as const) {
      const { from, to, side: parity, street, zip } = found[side]
      // A side with no houses says 0 to 0.
      if (!(from > 0) || !(to > 0)) continue
      const numbers = houseNumbers({ number: Math.min(from, to), high: Math.max(from, to), side: parity })
      if (from > to) numbers.reverse()
      for (const [i, number] of numbers.entries()) {
        const at = beside(line, (i + 0.5) / numbers.length, side)
        yield { type: 'Feature', properties: { number, street, zip }, geometry: at && { type: 'Point', coordinates: at } }
      }
    }
  }
}

// The spot some part of the way along a line, moved off to its left or right. A degree of longitude gets shorter away
// from the equator, so the distances are worked out in meters.
export function beside (line: Position[], share: number, side: 'left' | 'right'): Position | null {
  if (line.length < 2) return null
  const shrink = Math.cos(line[0][1] * Math.PI / 180)
  const steps = line.slice(1).map(([x, y], i) => {
    const [east, north] = [(x - line[i][0]) * METERS * shrink, (y - line[i][1]) * METERS]
    return { start: line[i], east, north, length: Math.hypot(east, north) }
  }).filter(({ length }) => length > 0)
  let left = share * steps.reduce((sum, { length }) => sum + length, 0)
  for (const { start, east, north, length } of steps) {
    if (left <= length) {
      const off = (side === 'left' ? SETBACK : -SETBACK) / length
      return [start[0] + (east * left / length - north * off) / METERS / shrink, start[1] + (north * left / length + east * off) / METERS]
    }
    left -= length
  }
  return null
}
