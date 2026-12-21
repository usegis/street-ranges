import type { Report } from './build.ts'

const MAX_LISTED = 12

const list = (items: string[]) => items.length > MAX_LISTED ? `${items.slice(0, MAX_LISTED).join(', ')} and ${items.length - MAX_LISTED} more` : items.join(', ')
const percent = (n: number, of: number) => `${(100 * n / Math.max(of, 1)).toFixed(1)}%`

// The report as lines to print: what was built, then each warning that applies, with what to look into.
export function summarize (name: string, report: Report): string[] {
  const lines = [`${name}: ${report.placed.toLocaleString('en-US')} of ${report.addresses.toLocaleString('en-US')} addresses placed in a precinct (${percent(report.placed, report.addresses)})`]
  const warn = (count: number, text: string) => { if (count > 0) lines.push(`  ! ${text}`) }
  warn(report.unreadable, `${report.unreadable.toLocaleString('en-US')} addresses couldn't be read (no house number, street or zipcode). Check the county's read() in its config.`)
  warn(report.outside, `${report.outside.toLocaleString('en-US')} addresses are outside every precinct outline. They may be just past the county line, or the outlines may have gaps.`)
  warn(report.overlapping, `${report.overlapping.toLocaleString('en-US')} addresses are inside two outlines, so the outlines overlap. The lookup says "may be in either" there.`)
  warn(report.split, `${report.split.toLocaleString('en-US')} ranges name two precincts.`)
  warn(report.noOutline.length, `${report.noOutline.length} precincts have addresses but no outline, so they answer without a map: ${list(report.noOutline)}`)
  warn(report.unused.length, `${report.unused.length} outlines have no addresses (open land, or a number written differently): ${list(report.unused)}`)
  warn(report.repeated.length, `${report.repeated.length} precincts are drawn in more than one piece, joined into one outline: ${list(report.repeated)}`)
  warn(report.unusual.length, `${report.unusual.length} precinct numbers have letters, dots or dashes; check they match the ballot: ${list(report.unusual)}`)
  warn(report.fewHomes.length, `${report.fewHomes.length} zipcodes have fewer than 20 addresses; they may be mostly in the next county or state: ${list(report.fewHomes.map(([zip, n]) => `${zip} (${n})`))}`)
  return lines
}
