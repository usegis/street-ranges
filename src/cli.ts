import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { County } from './county.ts'
import { readLayer, type Fetcher } from './arcgis.ts'
import { build, type Features } from './build.ts'
import { summarize } from './report.ts'
import { countyPage, pageName } from './page.ts'
import { washoe } from '../counties/nv-031-washoe.ts'
import { yuma } from '../counties/az-027-yuma.ts'

const COUNTIES: Record<string, County> = { 'nv-031-washoe': washoe, 'az-027-yuma': yuma }
const USAGE = `Usage: npm run build -- <county> [--fresh]\nCounties: ${Object.keys(COUNTIES).join(', ')}`

const fetcher: Fetcher = (url) => fetch(url, { headers: { 'User-Agent': 'street-ranges (https://github.com/usegis/street-ranges)' } })

// A layer from sources/, or from the county's server the first time (and with --fresh), saved for next time.
async function cached (path: string, load: () => Promise<Features>, fresh: boolean): Promise<Features> {
  if (!fresh && existsSync(path)) return JSON.parse(readFileSync(path, 'utf8')) as Features
  console.log(`  downloading ${path}`)
  const features = await load()
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, JSON.stringify(features))
  return features
}

const names = process.argv.slice(2).filter((arg) => !arg.startsWith('--'))
if (names.length === 0 || names.some((name) => !COUNTIES[name])) {
  console.error(USAGE)
  process.exit(1)
}
const fresh = process.argv.includes('--fresh')

for (const name of names) {
  const county = COUNTIES[name]
  const precincts = await cached(join('sources', name, 'precincts.json'), () => readLayer(county.precincts, true, fetcher), fresh)
  const addresses = await cached(join('sources', name, 'addresses.json'), () => readLayer(county.addresses, !county.addresses.precinct, fetcher), fresh)
  const built = build(county, precincts, addresses)
  const { files, entry, report } = built

  const out = join('out', county.state, 'counties')
  rmSync(join(out, county.key), { recursive: true, force: true })
  for (const [path, text] of files) {
    mkdirSync(dirname(join(out, path)), { recursive: true })
    writeFileSync(join(out, path), text)
  }
  const indexPath = join(out, 'index.json')
  const index = existsSync(indexPath) ? JSON.parse(readFileSync(indexPath, 'utf8')) : {}
  index[county.key] = entry
  writeFileSync(indexPath, JSON.stringify(index, null, 2) + '\n')

  const page = join('out', county.state, 'docs', 'counties', pageName(county))
  mkdirSync(dirname(page), { recursive: true })
  writeFileSync(page, countyPage(county, built))

  console.log(summarize(county.name, report).join('\n'))
  console.log(`  wrote ${files.size} files to ${join(out, county.key)}, and its page to ${page}`)
}
