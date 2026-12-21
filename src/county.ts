// What the build needs to know about one county. Each county gets a small file in counties/ that fills this in.

export interface Layer {
  // An ArcGIS layer's address, ending in /FeatureServer/<n> or /MapServer/<n>.
  url: string
  // The field to page through the layer in a steady order. Most layers have OBJECTID; some renamed it.
  order?: string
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
  state: string
  stateName: string
  stateFips: string
  fips: string
  // The two characters that start every precinct number and name the county's folder. precinct-lookup reads the
  // first two characters of a precinct number as its county, so a county whose code needs three digits (Carson City,
  // Nevada, is 510) can't be built until the lookup learns longer keys.
  key: string
  name: string
  precincts: Layer & {
    // The precinct number from one outline's fields, as the county prints it.
    number: (properties: Properties) => string
  }
  addresses: Layer & {
    // One address from a feature's fields, or undefined when it can't be read (no house number, say).
    read: (properties: Properties) => Address | undefined
    // When the county lists each address with its precinct (an "attributed" address layer), the precinct from its
    // fields. Leave it out and the build places each address point in the precinct outline around it instead.
    precinct?: (properties: Properties) => string | undefined
  }
  // A sentence or two for the top of DISCLAIMER.txt: the county's own terms if it publishes any, or ours.
  notice: string
}

// Text from a field, trimmed; numbers become text too, and anything else is empty.
export function text (value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : ''
}
