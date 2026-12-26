import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { readLayer, type Fetcher, type Pause } from './arcgis.ts'
import { build, type Features } from './build.ts'
import { readRows } from './list.ts'
import { summarize } from './report.ts'
import { countyPage, pageName } from './page.ts'
import { readLayerZip, tigerUrl } from './tiger.ts'
import { describePrecincts } from './describe.ts'
import { countyNames, loadCounty } from './counties.ts'

const COUNTIES = countyNames()
const USAGE = `Usage: npm run build -- <county> [--fresh]\nCounties: ${COUNTIES.join(', ')}`

// Says what's asking, so a county's server log can tell what this is and where to read about it.
const USER_AGENT = 'street-ranges/1.0 (precinct lookup files from public GIS layers; +https://github.com/usegis/street-ranges)'
const fetcher: Fetcher = (url) => fetch(url, { signal: AbortSignal.timeout(120_000), headers: { 'User-Agent': USER_AGENT } })

const pause: Pause = (seconds) => new Promise((resolve) => {
  console.log(`  no answer, asking again in ${seconds} seconds`)
  setTimeout(resolve, seconds * 1000)
})

// A layer from sources/, or from the county's server the first time (and with --fresh), saved for next time.
async function cached (path: string, load: () => Promise<Features>, fresh: boolean): Promise<Features> {
  if (!fresh && existsSync(path)) return JSON.parse(readFileSync(path, 'utf8')) as Features
  console.log(`  downloading ${path}`)
  const features = await load()
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, JSON.stringify(features))
  return features
}

// A TIGER layer's zip from sources/tiger/, or from the Census Bureau the first time, saved for next time.
async function tiger (layer: Parameters<typeof tigerUrl>[0], code: string) {
  const url = tigerUrl(layer, code)
  const path = join('sources', 'tiger', url.split('/').at(-1)!)
  if (!existsSync(path)) {
    console.log(`  downloading ${path}`)
    const reply = await fetcher(url)
    if (!reply.ok) throw new Error(`${reply.status} from ${url}`)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, Buffer.from(await reply.arrayBuffer()))
  }
  return readLayerZip(readFileSync(path))
}

const names = process.argv.slice(2).filter((arg) => !arg.startsWith('--'))
if (names.length === 0 || names.some((name) => !COUNTIES.includes(name))) {
  console.error(USAGE)
  process.exit(1)
}
const fresh = process.argv.includes('--fresh')

for (const name of names) {
  const county = await loadCounty(name)
  const precincts = await cached(join('sources', name, 'precincts.json'), () => readLayer(county.precincts, true, fetcher, pause), fresh)
  const addresses = await cached(join('sources', name, 'addresses.json'), () => readLayer(county.addresses, true, fetcher, pause), fresh)
  const list = county.list && join('sources', name, county.list.file)
  const rows = list && existsSync(list) ? readRows(readFileSync(list)) : undefined
  if (list && !rows) console.log(`  building without an attributed list. To add it, download it from ${county.list!.source}\n  and save it as ${list}`)
  const built = build(county, precincts, addresses, rows)
  const { files, entry, report } = built

  const out = join('out', county.state, 'counties')
  rmSync(join(out, county.fips), { recursive: true, force: true })
  for (const [path, text] of files) {
    mkdirSync(dirname(join(out, path)), { recursive: true })
    writeFileSync(join(out, path), text)
  }
  const indexPath = join(out, 'index.json')
  const index = existsSync(indexPath) ? JSON.parse(readFileSync(indexPath, 'utf8')) : {}
  index[county.fips] = entry
  writeFileSync(indexPath, JSON.stringify(index, null, 2) + '\n')

  const page = join('out', county.state, 'docs', pageName(county))
  mkdirSync(dirname(page), { recursive: true })
  const code = county.stateFips + county.fips
  const descriptions = describePrecincts(built.shapes, { places: await tiger('place', county.stateFips), roads: await tiger('roads', code), water: await tiger('areawater', code) })
  writeFileSync(page, countyPage(county, built, descriptions))

  console.log(summarize(county.name, report).join('\n'))
  console.log(`  wrote ${files.size} files to ${join(out, county.fips)}, and its page to ${page}`)
}
