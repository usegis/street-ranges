import type { Feature, Geometry, MultiPolygon, Point, Polygon } from 'geojson'
import { normalizeStreet, type Index, type Streets } from 'precinct-lookup'
import { housesAlong } from './centerlines.ts'
import { houseNumbers, isComplete } from './list.ts'
import type { Address, County, Properties } from './county.ts'
import { isArea, PrecinctMap, rounded } from './geometry.ts'
import { Homes, toRanges } from './ranges.ts'

export type Features = Array<Feature<Geometry | null, Properties>>

// A zipcode with fewer addresses than this is worth a look: it's often mostly in the next county, or a typo.
export const FEW = 20

// What the simple approach couldn't settle. None of these stop the build; they say where its answers are weakest.
export interface Report {
  addresses: number
  placed: number
  unreadable: number
  outside: number
  overlapping: number
  split: number
  // Where the county gives an address its precinct and the map has a precinct there too: how many addresses have both,
  // how many differ, and on which streets, most first. The county's own precinct is the answer either way.
  compared: number
  differ: number
  differStreets: Array<[string, number]>
  // With an attributed list from a file: its rows, the ones it couldn't read, and the address points it left out.
  list?: { rows: number, unreadable: number, filled: number }
  noOutline: string[]
  unused: string[]
  repeated: string[]
  unusual: string[]
  fewHomes: Array<[string, number]>
}

export interface Built {
  // Each file's path inside the state's counties/ folder, and its text.
  files: Map<string, string>
  entry: Index[string]
  report: Report
  // Each precinct with addresses, in order.
  precincts: string[]
  // Every precinct outline, by number, for describing the precincts.
  shapes: Map<string, Polygon | MultiPolygon>
}

// The outline of each precinct, by its number. A precinct drawn as two features (an island, say) becomes one.
function outlines (county: County, features: Features, report: Report): Map<string, Polygon | MultiPolygon> {
  const shapes = new Map<string, Polygon | MultiPolygon>()
  for (const { properties, geometry } of features) {
    const number = county.precincts.number(properties)
    if (!number || !isArea(geometry)) continue
    const before = shapes.get(number)
    if (before && !report.repeated.includes(number)) report.repeated.push(number)
    const parts = [before, geometry].flatMap((g) => g === undefined ? [] : g.type === 'Polygon' ? [g.coordinates] : g.coordinates)
    shapes.set(number, parts.length === 1 ? { type: 'Polygon', coordinates: parts[0] } : { type: 'MultiPolygon', coordinates: parts })
  }
  return shapes
}

// The id a precinct's outline carries: its number without the zeros in front, which is how the lookup names it.
const shapeId = (number: string) => number.replace(/^0+(?=.)/, '')

// The precincts a set of ranges gives an address, without the county's code in front, or undefined when none covers it.
function answers (byZip: Map<string, Streets>, code: number) {
  return (zip: string, street: string, number: number): string[] | undefined => {
    const range = byZip.get(zip)?.[street]?.find(([low, high]) => low <= number && number <= high && low % 2 === number % 2)
    return range?.slice(2).map((precinct) => String(precinct).slice(code))
  }
}

// Streets one range to a line, so a change in a county's data reads as a short diff.
function streetsFile (streets: Streets): string {
  const lines = Object.keys(streets).sort().map((street) =>
    `  ${JSON.stringify(street)}: [\n${streets[street].map((range) => `    ${JSON.stringify(range).replace(/,/g, ', ')}`).join(',\n')}\n  ]`)
  return `{\n${lines.join(',\n')}\n}\n`
}

// Turn one county's precinct outlines and addresses into the files precinct-lookup reads.
export function build (county: County, precinctFeatures: Features, addressFeatures: Features, rows?: Iterable<Properties>): Built {
  const report: Report = { addresses: 0, placed: 0, unreadable: 0, outside: 0, overlapping: 0, split: 0, compared: 0, differ: 0, differStreets: [], noOutline: [], unused: [], repeated: [], unusual: [], fewHomes: [] }
  const shapes = outlines(county, precinctFeatures, report)
  const map = new PrecinctMap(shapes)
  const homes = new Homes()
  const perZip = new Map<string, number>()
  const listed = new Set<string>()
  const differing = new Map<string, number>()

  const add = (zip: string, street: string, number: number, precincts: string[]) => {
    for (const precinct of precincts) {
      homes.add(zip, street, number, county.fips + precinct)
      listed.add(precinct)
    }
    perZip.set(zip, (perZip.get(zip) ?? 0) + 1)
  }

  // The list goes first. Its ranges then say which address points it already answers, and with which precinct.
  if (county.list && rows) {
    report.list = { rows: 0, unreadable: 0, filled: 0 }
    for (const row of rows) {
      report.list.rows++
      const entry = county.list.read(row)
      if (!isComplete(entry)) {
        report.list.unreadable++
        continue
      }
      for (const number of houseNumbers(entry)) add(entry.zip, normalizeStreet(entry.street), number, [entry.precinct])
    }
  }
  const onList = answers(toRanges(homes), county.fips.length)

  const { sides, read } = county.addresses
  for (const { properties, geometry } of sides ? housesAlong(addressFeatures, sides) : addressFeatures) {
    report.addresses++
    const address = sides ? properties as Address & Properties : read?.(properties)
    if (!address || !address.zip || !address.street || !(address.number > 0)) {
      report.unreadable++
      continue
    }
    // An attributed layer says which precinct. Otherwise the address point says where, and the outlines say which.
    // A point inside two outlines usually means they overlap a little along a shared line. Both are kept, so the
    // lookup answers "may be in either" there rather than guessing.
    const onMap = map.precinctsAt((geometry as Point | null)?.coordinates ?? [NaN, NaN])
    const street = normalizeStreet(address.street)
    const fromList = onList(address.zip, street, address.number)
    const own = county.addresses.precinct?.(properties)
    const known = fromList ?? (own ? [own] : undefined)
    const precincts = known ?? onMap
    if (precincts.length === 0) {
      report.outside++
      continue
    }
    if (!known && precincts.length > 1) report.overlapping++
    if (known && onMap.length > 0) {
      report.compared++
      if (!onMap.some((precinct) => known.includes(precinct))) {
        report.differ++
        differing.set(`${street} ${address.zip}`, (differing.get(`${street} ${address.zip}`) ?? 0) + 1)
      }
    }
    report.placed++
    if (fromList) continue
    if (report.list) report.list.filled++
    add(address.zip, street, address.number, precincts)
  }

  const byZip = toRanges(homes)
  const files = new Map<string, string>()
  const zipsOf = new Map<string, Set<string>>()
  for (const [zip, streets] of byZip) {
    files.set(`${county.fips}/streets/${zip}.json`, streetsFile(streets))
    for (const [,, ...precincts] of Object.values(streets).flat()) {
      for (const precinct of precincts) {
        const number = precinct!.slice(county.fips.length)
        zipsOf.set(number, (zipsOf.get(number) ?? new Set()).add(zip))
      }
    }
    report.split += Object.values(streets).flat().filter((range) => range.length === 4).length
  }

  const drawn = [...zipsOf.keys()].filter((number) => shapes.has(number)).sort((a, b) => a.length - b.length || (a < b ? -1 : 1))
  const featuresByZip = new Map<string, string[]>()
  for (const number of drawn) {
    const feature = JSON.stringify({ type: 'Feature', id: shapeId(number), properties: {}, geometry: rounded(shapes.get(number)!) })
    for (const zip of zipsOf.get(number)!) featuresByZip.set(zip, [...(featuresByZip.get(zip) ?? []), feature])
  }
  for (const [zip, features] of [...featuresByZip].sort()) {
    files.set(`${county.fips}/shapes/${zip}.json`, `{"type":"FeatureCollection","features":[\n${features.join(',\n')}\n]}\n`)
  }
  const index = Object.fromEntries(drawn.map((number) => [shapeId(number), [...zipsOf.get(number)!].sort()[0]]))
  files.set(`${county.fips}/shapes/index.json`, JSON.stringify(index, null, 0).replace(/,/g, ',\n') + '\n')
  files.set(`${county.fips}/DISCLAIMER.txt`, disclaimer(county, !!report.list))

  report.differStreets = [...differing].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  report.noOutline = [...listed].filter((number) => !shapes.has(number)).sort()
  report.unused = [...shapes.keys()].filter((number) => !listed.has(number)).sort()
  // Zeros in front are fine when every number has them (Yuma's 001); letters, dots and dashes are worth a look.
  report.unusual = [...new Set([...shapes.keys(), ...listed])].filter((number) => /\D/.test(number)).sort()
  report.fewHomes = [...perZip].filter(([, n]) => n < FEW).sort()
  const precincts = [...zipsOf.keys()].sort((a, b) => a.length - b.length || (a < b ? -1 : 1))
  return { files, entry: { name: county.name, zipcodes: [...byZip.keys()].sort() }, report, precincts, shapes }
}

// DISCLAIMER.txt in the layout the lookup's disclaimer page lays out: headings in capitals, paragraphs between blank lines.
export function disclaimer (county: County, withList = false): string {
  return [
    'DATA',
    county.notice,
    'Built with the street-ranges sample build, which takes the simple approach: it has not been checked for accuracy.',
    'SOURCES',
    `Precinct map: ${county.precincts.url}`,
    ...(withList ? [`Attributed list: ${county.list!.source}`] : []),
    `${county.addresses.sides ? 'Road centerlines' : 'Addresses'}: ${county.addresses.url}`
  ].join('\n\n') + '\n'
}
