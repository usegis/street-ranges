// What the build needs to know about one county. Each county gets a small file in counties/ that fills this in.

export interface Layer {
  // An ArcGIS layer's address, ending in /FeatureServer/<n> or /MapServer/<n>.
  url: string
  // The field to page through the layer in a steady order. Most layers have OBJECTID; some renamed it.
  order?: string
  // The fields the build asks for: every one read below, and no others, since a layer can hold more than a build needs.
  fields: string[]
}

// One address as the build reads it: a house number, a street name as the county writes it, and a zipcode.
export interface Address {
  number: number
  street: string
  zip: string
}

// One row of an attributed list: an address and its precinct. A row can also cover a run of house numbers, from number
// to high, on the odd side, the even side or, with no side, both.
export interface Listed extends Address {
  precinct: string
  high?: number
  side?: 'odd' | 'even'
}

// The house numbers on one side of a block of road, in the direction the road is drawn: from 211 to 201, say. Most sides
// are all odd or all even; with no side given, it's every number. A side with no houses is from 0 to 0.
export interface RoadSide {
  from: number
  to: number
  side?: 'odd' | 'even'
  street: string
  zip: string
}

export type Properties = Record<string, unknown>

export interface County {
  // The state's two-letter abbreviation, its name and its two-digit Census (FIPS) code, and the county's three-digit one.
  // The county's code starts every precinct number and names the county's folder.
  state: string
  stateName: string
  stateFips: string
  fips: string
  name: string
  // Its state and number in usegis.org/lookup's links, where they aren't its state and code: California's counties are
  // numbered 1 to 58 there.
  lookupKey?: string
  precincts: Layer & {
    // The precinct number from one outline's fields, as the county prints it.
    number: (properties: Properties) => string
  }
  addresses: Layer & {
    // One address from a feature's fields, or undefined when it can't be read (no house number, say).
    read?: (properties: Properties) => Address | undefined
    // When the county has no address points but its road centerlines have house numbers, the two sides of one block.
    // The build works out where each house number is along the road. Use this in place of read.
    sides?: (properties: Properties) => { left: RoadSide, right: RoadSide }
    // When the county lists each address with its precinct (an "attributed" address layer), the precinct from its
    // fields. Leave it out and the build places each address point in the precinct outline around it instead, as it
    // does for an address the layer has no precinct for.
    precinct?: (properties: Properties) => string | undefined
  }
  // An attributed list that comes as a file, not a layer, saved by a person in the county's folder in sources/. The list
  // answers first, and the addresses above fill in what it leaves out. The build works without the file, too.
  list?: {
    file: string
    // The web page it comes from.
    source: string
    // The file's own link on that page, if it has one, so the fetch script can start the download in the browser.
    download?: string
    // One row's address and precinct. Only what this returns is used; the rest of the row goes no further.
    read: (row: Properties) => Listed | undefined
  }
  // A sentence or two for the top of DISCLAIMER.txt: the county's own terms if it publishes any, or ours.
  notice: string
}

// Text from a field, trimmed; numbers become text too, and anything else is empty.
export function text (value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : ''
}

// A street without the unit some counties write after it: MAIN ST from MAIN ST APT 4, MAIN ST 38 or MAIN ST L. The
// lookup ignores units people type, so a unit left on the street would hide the address. A number or letter only counts
// after a street type, and not one that numbers its roads: COUNTY RD 12 is a whole name. E, N, S and W are directions.
const NAMED_UNIT = /[ ,]+(?:(?:APT|UNIT|STE|SUITE|SPC|BLDG)\b|#).*$/i
const BARE_UNIT = /(?<=(?<!\b(?:COUNTY|CO|STATE|FOREST) )\b(?:ST|AVE|RD|LN|DR|CT|WAY|PL|BLVD|CIR|TER|LOOP|TRL)),? (?:\d+[A-Z]?|[A-DF-MO-RT-VX-Z]\d*)$/i
export const withoutUnit = (street: string) => street.replace(NAMED_UNIT, '').replace(BARE_UNIT, '')
