import { readFileSync, writeFileSync } from 'node:fs'
import { readExtract, toCsv } from './sgmj001.ts'

const [input, output] = process.argv.slice(2)
if (!input || !output) {
  console.log('Usage: npm run convert -- <SGMJ001 street extract> <ranges.csv>')
  process.exit(1)
}
// DFM writes its exports in Windows' Latin-1, not UTF-8.
const csv = toCsv(readExtract(readFileSync(input, 'latin1')))
writeFileSync(output, csv)
console.log(`${csv.split('\n').length - 2} ranges written to ${output}`)
