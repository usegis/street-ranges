import type { MultiPolygon, Polygon, Position } from 'geojson'
import { PrecinctMap } from './geometry.ts'
import type { TigerShape } from './tiger.ts'

// A short description of each precinct from TIGER, such as "Reno, near Plumas St and Mt Rose St": the towns its
// roads run through, then its landmarks (highways, roads, lakes) that are mostly inside it and big within it, so
// two precincts on one long road aren't both named for it. A precinct with no landmark of its own is named by the
// roads along its edge: "along Kietzke Ln". The number names a precinct; descriptions needn't be unique.

export interface Tiger { places: TigerShape[], roads: TigerShape[], water: TigerShape[] }

// Places along each road to check, as fractions of its length, and how far to each side a house sits.
const SAMPLES = [0.1, 0.3, 0.5, 0.7, 0.9]
const OFFSET = 15

// "US Hwy 395", "State Rte 445" and "State Hwy 341" are Highway 395, 445 and 341; "I- 80" is Interstate 80.
export function highway (name: string): string | undefined {
  const interstate = name.match(/^I- ?(\d+)$/)
  if (interstate) return `Interstate ${interstate[1]}`
  const road = name.match(/^(?:US Hwy|State Rte|State Hwy) (\d+)\b/)
  return road ? `Highway ${road[1]}` : undefined
}

// TIGER shortens water names: "Marlette Lk" is Marlette Lake.
const WATER: Array<[RegExp, string]> = [[/\bLks\b/g, 'Lakes'], [/\bLk\b/g, 'Lake'], [/\bCrk\b/g, 'Creek'], [/\bRiv\b/g, 'River'], [/\bRes\b/g, 'Reservoir']]
export const water = (name: string) => WATER.reduce((text, [pattern, word]) => text.replace(pattern, word), name)

// A road with no real name: "Un Aly" is an unnamed alley, and "Os001" or "Fs123" is only a code.
const unnamed = (name: string) => !name || name.startsWith('Un ') || /^[A-Za-z]{1,3}\d+$/.test(name)

// Amounts by name, for one precinct.
class Tally extends Map<string, number> {
  add (name: string, amount: number) { this.set(name, (this.get(name) ?? 0) + amount) }

  // The biggest n names, skipping a second spelling of one already taken (TIGER has Lake Crest Rd and Lakecrest Rd).
  top (n: number): string[] {
    const seen = new Set<string>()
    return [...this].sort(([, a], [, b]) => b - a).map(([name]) => name)
      .filter((name) => !seen.has(name.replace(/ /g, '').toLowerCase()) && !!seen.add(name.replace(/ /g, '').toLowerCase()))
      .slice(0, n)
  }
}

class Tallies extends Map<string, Tally> {
  add (precinct: string, name: string, amount: number) {
    if (!this.has(precinct)) this.set(precinct, new Tally())
    this.get(precinct)!.add(name, amount)
  }
}

export const words = (names: string[]) => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`

// A shape's rings as polygons. A shapefile draws an area's outline clockwise and its holes the other way, each hole
// after the outline it's in.
export function areas (rings: Position[][]): Polygon[] {
  const polygons: Polygon[] = []
  for (const ring of rings) {
    const clockwise = ring.slice(1).reduce((sum, [x, y], i) => sum + (x - ring[i][0]) * (y + ring[i][1]), 0) > 0
    if (clockwise || polygons.length === 0) polygons.push({ type: 'Polygon', coordinates: [ring] })
    else polygons.at(-1)!.coordinates.push(ring)
  }
  return polygons
}

export function describePrecincts (shapes: Map<string, Polygon | MultiPolygon>, tiger: Tiger): Map<string, string> {
  const precincts = new PrecinctMap(shapes)
  const at = (point: Position) => precincts.precinctsAt(point)[0]
  const placeNames = new Map(tiger.places.map(({ fields }) => [fields.GEOID, fields.NAME]))
  const places = new PrecinctMap(new Map(tiger.places.map(({ fields, parts }) =>
    [fields.GEOID, { type: 'MultiPolygon', coordinates: areas(parts).map((p) => p.coordinates) }])))

  // Meters in a degree, near enough across one county.
  const middle = [...shapes.values()][0]?.coordinates.flat(3)[1] as number ?? 0
  const metersX = 111320 * Math.cos(middle * Math.PI / 180)
  const metersY = 110574

  const towns = new Tallies()
  const highways = new Tallies()
  const streets = new Tallies()
  const lakes = new Tallies()
  const edges = new Tallies()
  for (const { fields, parts } of tiger.roads) {
    const name = fields.FULLNAME
    if (unnamed(name)) continue
    for (const line of parts.filter((part) => part.length > 1)) {
      const pieces = line.slice(1).map((b, i) => {
        const a = line[i]
        return { a, b, length: Math.hypot((b[0] - a[0]) * metersX, (b[1] - a[1]) * metersY) }
      })
      const length = pieces.reduce((sum, piece) => sum + piece.length, 0)
      if (length === 0) continue
      for (const t of SAMPLES) {
        let left = t * length
        const piece = pieces.find((p) => (left -= p.length) <= 0)!
        const u = 1 + left / piece.length
        const [x, y] = [piece.a[0] + u * (piece.b[0] - piece.a[0]), piece.a[1] + u * (piece.b[1] - piece.a[1])]
        const [dx, dy] = [(piece.b[0] - piece.a[0]) * metersX / piece.length, (piece.b[1] - piece.a[1]) * metersY / piece.length]
        for (const side of [1, -1]) {
          const beside = at([x - side * dy * OFFSET / metersX, y + side * dx * OFFSET / metersY])
          if (beside) edges.add(beside, highway(name) ?? name, length)
        }
        const precinct = at([x, y])
        if (!precinct) continue
        const place = places.precinctsAt([x, y])[0]
        if (place) towns.add(precinct, placeNames.get(place)!, length)
        // Highways count however TIGER files them; other roads count unless they're a freeway's ramps or a forest route.
        if (highway(name)) highways.add(precinct, highway(name)!, length)
        else if (!['S1100', 'S1200', 'S1630'].includes(fields.MTFCC) && !name.startsWith('Forest Rte')) streets.add(precinct, name, length)
      }
    }
  }
  for (const { fields, parts } of tiger.water) {
    if (!fields.FULLNAME) continue
    for (const ring of parts) {
      for (const point of ring.filter((_, i) => i % Math.max(1, Math.floor(ring.length / 40)) === 0)) {
        const precinct = at(point)
        if (precinct) lakes.add(precinct, water(fields.FULLNAME), 1)
      }
    }
  }

  // A landmark scores by how much of it is in this precinct, times how big it is next to the precinct's biggest.
  const landmarks = new Tallies()
  for (const kind of [highways, streets, lakes]) {
    const totals = new Tally()
    for (const tally of kind.values()) for (const [name, amount] of tally) totals.add(name, amount)
    for (const [precinct, tally] of kind) {
      const top = Math.max(...tally.values())
      for (const [name, amount] of tally) landmarks.add(precinct, name, (amount / totals.get(name)!) * (amount / top))
    }
  }

  // The town at each precinct's middle, for one with no road in a town.
  const middles = new Map([...shapes].map(([number, shape]) => {
    const points = shape.coordinates.flat(shape.type === 'Polygon' ? 1 : 2) as Position[]
    return [number, [points.reduce((sum, [x]) => sum + x, 0) / points.length, points.reduce((sum, [, y]) => sum + y, 0) / points.length]]
  }))
  const townAt = (number: string) => placeNames.get(places.precinctsAt(middles.get(number)!)[0]) ?? ''

  // A precinct too small for any road's samples to land in or beside: the road nearest its middle.
  const blank = [...shapes.keys()].filter((number) => !landmarks.has(number) && !edges.has(number))
    .map((number) => ({ number, middle: middles.get(number)!, road: '', distance: Infinity }))
  const meters = ([x, y]: Position) => [x * metersX, y * metersY]
  for (const { fields, parts } of blank.length ? tiger.roads : []) {
    if (unnamed(fields.FULLNAME)) continue
    for (const line of parts) {
      for (const precinct of blank) {
        const distance = distanceToLine(meters(precinct.middle), line.map(meters))
        if (distance < precinct.distance) Object.assign(precinct, { distance, road: highway(fields.FULLNAME) ?? fields.FULLNAME })
      }
    }
  }
  const nearest = new Map(blank.map(({ number, road }) => [number, road]))

  const descriptions = new Map<string, string>()
  for (const number of shapes.keys()) {
    const town = words(towns.get(number)?.top(2) ?? []) || townAt(number)
    // With no town, a third landmark helps place it.
    const marks = nearest.has(number) ? [nearest.get(number)!].filter(Boolean) : landmarks.get(number)?.top(town ? 2 : 3) ?? []
    const along = edges.get(number)?.top(2) ?? []
    const where = marks.length ? (town ? `near ${words(marks)}` : words(marks)) : along.length ? `along ${words(along)}` : ''
    const text = [town, where].filter(Boolean).join(', ')
    if (text) descriptions.set(number, text[0].toUpperCase() + text.slice(1))
  }
  return descriptions
}

// How far a point is from the nearest point of a line, in the line's units.
export function distanceToLine ([x, y]: Position, line: Position[]): number {
  if (line.length === 1) return Math.hypot(x - line[0][0], y - line[0][1])
  return Math.min(...line.slice(1).map(([bx, by], i) => {
    const [ax, ay] = line[i]
    const squared = (bx - ax) ** 2 + (by - ay) ** 2
    const t = squared ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / squared)) : 0
    return Math.hypot(x - (ax + t * (bx - ax)), y - (ay + t * (by - ay)))
  }))
}
