import { Homes, toRanges } from './ranges.ts'

// A county's street extract (DFM's SGMJ001) lists every address with its precinct, plus columns a lookup has no use
// for. This turns it into street ranges, one row per run of house numbers on one side of a street in one precinct:
//
//   Street,Type,Direction,Zip,From,To,Side,Precinct
//   LAUREL,ST,--,94025,701,799,O,44013
//
// the same columns as DIMS's Street Detail Full report (300.11). Direction is the one before the name, then `--`,
// then the one after it, so `N--` is N Main St and `--W` is Civic Center Dr W.

// Address types that aren't somewhere a voter lives or looks up.
export const NOT_HOMES = new Set(['Exception Address', 'Mail Drop', 'Drop Box', 'No-Residence'])

export const HEADER = 'Street,Type,Direction,Zip,From,To,Side,Precinct'

// DFM writes its column names with a type prefix (szStreetName, lHouseNumLo, sPrecinctID); some exports drop it
// (StreetName, HouseNumLo, PrecinctID), and some call the type StreetType rather than StreetSuffix.
function columnName (name: string): string {
  const plain = name.trim().replace(/^(?:sz|dt|s|l|i)(?=[A-Z])/, '')
  return plain === 'StreetSuffix' ? 'StreetType' : plain
}

// One line of a tab-separated export, or of a comma-separated one with "quoted" fields.
function fields (line: string, delimiter: string): string[] {
  if (delimiter === '\t') return line.split('\t')
  const found: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const char = line[i]
    if (quoted && char === '"' && line[i + 1] === '"') {
      field += '"'
      i++
    } else if (char === '"') {
      quoted = !quoted
    } else if (char === ',' && !quoted) {
      found.push(field)
      field = ''
    } else {
      field += char
    }
  }
  return [...found, field]
}

const STREET_PARTS = ['PreDir', 'StreetName', 'StreetType', 'PostDir'] as const

// The house numbers one row covers. Nearly every row is a single address, but a few run from HouseNumLo to HouseNumHi,
// on the odd side of the street (`O`), the even side (`E`) or both.
function houseNumbers (row: Record<string, string>): number[] {
  const low = Number(row.HouseNumLo)
  const high = Math.max(low, Number(row.HouseNumHi) || 0)
  const step = row.SideCode === 'O' || row.SideCode === 'E' ? 2 : 1
  const numbers: number[] = []
  for (let number = low; number <= high; number += step) numbers.push(number)
  return numbers
}

// Each address in the extract, read into Homes by its zipcode, street and house number. The street is kept in its
// four parts, so the ranges can be written back out in the same columns.
//
// Some counties divide a precinct into portions with precincts of their own on the ballot, 1010-1 and 1010-2. With
// `portions`, each precinct is named that way; other counties fill in the portion without using it, so it's a choice.
export function readExtract (text: string, { portions = false } = {}): Homes {
  const lines = text.split(/\r?\n/)
  const delimiter = lines[0].includes('\t') ? '\t' : ','
  const names = fields(lines[0], delimiter).map(columnName)
  const needed = ['HouseNumLo', 'Zip', 'PrecinctID', ...STREET_PARTS, ...(portions ? ['PrecinctPortion'] : [])]
  const missing = needed.filter((name) => !names.includes(name))
  if (missing.length) throw new Error(`Not a street extract: no ${missing.join(', ')} column`)
  const homes = new Homes()
  for (const line of lines.slice(1)) {
    if (!line.trim()) continue
    const values = fields(line, delimiter)
    const row = Object.fromEntries(names.map((name, i) => [name, (values[i] ?? '').trim()]))
    // A stray tab typed into the parcel number pushes the precinct and its portion, which come after it, one column to
    // the right.
    const extra = values.length - names.length
    if (extra > 0 && !row.PrecinctID) {
      for (const name of ['PrecinctID', 'PrecinctPortion']) row[name] = values[names.indexOf(name) + extra].trim()
    }
    if (!/^\d+$/.test(row.HouseNumLo) || Number(row.HouseNumLo) === 0 || !row.PrecinctID || NOT_HOMES.has(row.AddrTypeDesc)) continue
    const street = JSON.stringify(STREET_PARTS.map((part) => row[part].toUpperCase()))
    const precinct = portions && row.PrecinctPortion ? `${row.PrecinctID}-${row.PrecinctPortion}` : row.PrecinctID
    for (const number of houseNumbers(row)) homes.add(row.Zip.slice(0, 5), street, number, precinct)
  }
  return homes
}

// The ranges as CSV text. An address the county lists in two precincts becomes two rows with the same numbers.
export function toCsv (homes: Homes): string {
  const rows: string[][] = []
  for (const [zip, streets] of toRanges(homes)) {
    for (const [street, ranges] of Object.entries(streets)) {
      const [pre, name, type, post] = JSON.parse(street) as string[]
      for (const [low, high, ...precincts] of ranges) {
        for (const precinct of precincts.filter((id) => id !== undefined)) {
          rows.push([name, type, `${pre}--${post}`, zip, String(low), String(high), low % 2 ? 'O' : 'E', precinct])
        }
      }
    }
  }
  rows.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]) || a[2].localeCompare(b[2]) ||
    a[3].localeCompare(b[3]) || Number(a[4]) - Number(b[4]) || a[6].localeCompare(b[6]))
  return [HEADER, ...rows.map((row) => row.map(quoted).join(','))].join('\n') + '\n'
}

function quoted (value: string): string {
  return /[",]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}
