import { readFileSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { readExtract, toCsv } from './sgmj001.ts'

const { values, positionals: [input, output] } = parseArgs({
  allowPositionals: true,
  options: { portions: { type: 'boolean', default: false } }
})
if (!input || !output) {
  console.log('Usage: npm run convert -- <SGMJ001 street extract> <ranges.csv> [--portions]')
  process.exit(1)
}
// DFM writes its exports in Windows' Latin-1, not UTF-8.
const csv = toCsv(readExtract(readFileSync(input, 'latin1'), values))
writeFileSync(output, csv)
console.log(`${csv.split('\n').length - 2} ranges written to ${output}`)
