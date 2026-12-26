import { text, type Listed, type Properties } from './county.ts'

// An attributed list as a file: a table with a row of headings, separated by tabs or commas. Each row comes back as
// its fields by heading. UTF-8 is tried first, then the older Windows encoding many elections systems still write.
export function * readRows (bytes: Uint8Array): Generator<Record<string, string>> {
  const [first, ...lines] = decode(bytes).split(/\r?\n/)
  const delimiter = first.includes('\t') ? '\t' : ','
  const headings = split(first, delimiter)
  for (const line of lines) {
    if (!line.trim()) continue
    const values = split(line, delimiter)
    yield Object.fromEntries(headings.map((heading, i) => [heading, values[i] ?? '']))
  }
}

function decode (bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

// One line's fields. In a comma-separated file a field with a comma in it is "quoted", and a quote inside is doubled.
function split (line: string, delimiter: string): string[] {
  if (delimiter === '\t') return line.split('\t').map((field) => field.trim())
  return [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map(([, quoted, plain]) => (quoted?.replaceAll('""', '"') ?? plain).trim())
}

// Reads a row of the SGMJ001 street extract, which many California counties' elections system writes. Its headings come
// with a letter or two for their type (szStreetName) or without (StreetName), so each is looked for both ways.
export function streetExtract (row: Properties): Listed | undefined {
  const field = (...names: string[]) => names.flatMap((name) => ['', 's', 'sz', 'l'].map((type) => text(row[type + name]))).find((value) => value) ?? ''
  const side = { O: 'odd', E: 'even' }[field('SideCode')] as Listed['side']
  const [number, high] = [Number(field('HouseNumLo')), Number(field('HouseNumHi'))]
  return {
    number,
    ...(high > number ? { high, side } : {}),
    street: [field('PreDir'), field('StreetName'), field('StreetType', 'StreetSuffix'), field('PostDir')].filter(Boolean).join(' '),
    zip: field('Zip').slice(0, 5),
    precinct: field('PrecinctID')
  }
}

// Whether a row was read in full: a house number, street, zipcode and precinct.
export const isComplete = (entry: Listed | undefined): entry is Listed =>
  !!entry && !!entry.zip && !!entry.street && !!entry.precinct && entry.number > 0

// The house numbers a row covers: one, or a run of them on the odd side, the even side or both.
export function houseNumbers ({ number, high = number, side }: Pick<Listed, 'number' | 'high' | 'side'>): number[] {
  const step = side ? 2 : 1
  return Array.from({ length: Math.floor((high - number) / step) + 1 }, (_, i) => number + i * step)
}
