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
    read: (properties: Properties) => Address | undefined
    // When the county lists each address with its precinct (an "attributed" address layer), the precinct from its
    // fields. Leave it out and the build places each address point in the precinct outline around it instead, as it
    // does for an address the layer has no precinct for.
    precinct?: (properties: Properties) => string | undefined
  }
  // A sentence or two for the top of DISCLAIMER.txt: the county's own terms if it publishes any, or ours.
  notice: string
}

// Text from a field, trimmed; numbers become text too, and anything else is empty.
export function text (value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : ''
}
