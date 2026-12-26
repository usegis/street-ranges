import type { Report } from './build.ts'

const MAX_LISTED = 12

const list = (items: string[]) => items.length > MAX_LISTED ? `${items.slice(0, MAX_LISTED).join(', ')} and ${items.length - MAX_LISTED} more` : items.join(', ')
export const percent = (n: number, of: number) => `${(100 * n / Math.max(of, 1)).toFixed(1)}%`

// The report as lines to print: what was built, then each warning that applies, with what to look into.
export function summarize (name: string, report: Report): string[] {
  const headline = `${name}: ${report.placed.toLocaleString('en-US')} of ${report.addresses.toLocaleString('en-US')} addresses placed in a precinct (${percent(report.placed, report.addresses)})`
  return [headline, ...fromList(report), ...agreement(report).map((line) => `  ${line}`), ...streets(report), ...warnings(report).map((warning) => `  ! ${warning}`)]
}

// How often the county's own precinct for an address is also the one the map has there.
export function agreement ({ compared, differ }: Report): string[] {
  if (compared === 0) return []
  const same = `The county's list and its map agree on ${(compared - differ).toLocaleString('en-US')} of ${compared.toLocaleString('en-US')} addresses (${percent(compared - differ, compared)}).`
  return [differ === 0 ? same : `${same} The list is the answer for the other ${differ.toLocaleString('en-US')}.`]
}

const fromList = ({ list }: Report) => list
  ? [`  ${list.rows.toLocaleString('en-US')} rows read from the attributed list. Address points filled in ${list.filled.toLocaleString('en-US')} addresses it leaves out.`]
  : []

// A few are normal. A whole street may mean a number is being read wrong, or one source is older.
const streets = ({ differStreets }: Report) =>
  differStreets.length ? [`  Streets where they differ: ${list(differStreets.map(([street, n]) => `${street} (${n})`))}`] : []

// Each warning that applies, as a sentence: what the simple approach couldn't settle, and what to look into.
export function warnings (report: Report): string[] {
  const lines: string[] = []
  // The first form for one, the second for any other count: "1 range names", "9 ranges name".
  const warn = (count: number, one: string, many: string) => {
    if (count > 0) lines.push(`${count.toLocaleString('en-US')} ${count === 1 ? one : many}`)
  }
  warn(report.unreadable, 'address couldn\'t be read (no house number, street or zipcode). Check the county\'s read() in its config.',
    'addresses couldn\'t be read (no house number, street or zipcode). Check the county\'s read() in its config.')
  warn(report.list?.unreadable ?? 0, 'row of the list couldn\'t be read (no house number, street, zipcode or precinct). Check the list\'s read() in the county\'s config.',
    'rows of the list couldn\'t be read (no house number, street, zipcode or precinct). Check the list\'s read() in the county\'s config.')
  warn(report.outside, 'address is outside every precinct outline. It may be just past the county line, or the outlines may have a gap.',
    'addresses are outside every precinct outline. They may be just past the county line, or the outlines may have gaps.')
  warn(report.overlapping, 'address is inside two outlines, so the outlines overlap. The lookup says "may be in either" there.',
    'addresses are inside two outlines, so the outlines overlap. The lookup says "may be in either" there.')
  warn(report.split, 'range names two precincts.', 'ranges name two precincts.')
  warn(report.noOutline.length, `precinct has addresses but no outline, so it answers without a map: ${list(report.noOutline)}`,
    `precincts have addresses but no outline, so they answer without a map: ${list(report.noOutline)}`)
  warn(report.unused.length, `outline has no addresses (open land, or a number written differently): ${list(report.unused)}`,
    `outlines have no addresses (open land, or a number written differently): ${list(report.unused)}`)
  warn(report.repeated.length, `precinct is drawn in more than one piece, joined into one outline: ${list(report.repeated)}`,
    `precincts are drawn in more than one piece, joined into one outline: ${list(report.repeated)}`)
  warn(report.unusual.length, `precinct number has letters, dots or dashes; check it matches the ballot: ${list(report.unusual)}`,
    `precinct numbers have letters, dots or dashes; check they match the ballot: ${list(report.unusual)}`)
  const few = list(report.fewHomes.map(([zip, n]) => `${zip} (${n})`))
  warn(report.fewHomes.length, `zipcode has fewer than 20 addresses; it may be mostly in the next county or state: ${few}`,
    `zipcodes have fewer than 20 addresses; they may be mostly in the next county or state: ${few}`)
  return lines
}
