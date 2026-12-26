import { ask, type Fetcher, type Pause } from './arcgis.ts'
import type { Properties } from './county.ts'

// Enough features to find a value for most fields, since the first few are often blank.
const SAMPLE = 50
const VALUES = 3
const LONGEST = 40
// Someone is waiting, and may have the address wrong, so it only asks again once.
const PAUSES = [2]
// Shown by name only, since a build has no use for how many voters live somewhere.
const VOTER_COUNT = /voter.*count/i

// What an ArcGIS server says about a layer, or about a service, which lists its layers.
interface About {
  name?: string
  geometryType?: string
  maxRecordCount?: number
  supportedQueryFormats?: string
  supportsPagination?: boolean
  advancedQueryCapabilities?: { supportsPagination?: boolean }
  objectIdField?: string
  fields?: Array<{ name: string, type: string }> | null
  layers?: Array<{ id: number, name: string }>
}

const SHAPES: Record<string, string> = { esriGeometryPoint: 'points', esriGeometryMultipoint: 'points', esriGeometryPolygon: 'outlines', esriGeometryPolyline: 'lines' }

// What's in an ArcGIS layer, in lines to print: how many features, whether the build can read it, and each field's name
// with a few of its values. Given a whole service, it lists the layers to choose from.
export async function describeLayer (address: string, fetcher: Fetcher, pause: Pause): Promise<string[]> {
  const url = address.replace(/\?.*$/, '').replace(/\/(query)?\/?$/, '')
  const about = await ask<About>(`${url}?f=json`, fetcher, pause, PAUSES)
  if (!about.fields) return describeService(url, about)

  const { count } = await ask<{ count: number }>(`${url}/query?where=1%3D1&returnCountOnly=true&f=json`, fetcher, pause, PAUSES)
  const lines = [`${about.name}: ${count.toLocaleString('en-US')} ${SHAPES[about.geometryType ?? ''] ?? 'rows, with no location'}`]

  const order = about.objectIdField || about.fields.find((field) => field.type === 'esriFieldTypeOID')?.name
  const problems = whyNot(about, order)
  if (problems.length) lines.push(...problems.map((problem) => `  ! The build can't read it: ${problem}`))
  else lines.push(`  The build can read it, up to ${about.maxRecordCount?.toLocaleString('en-US')} at a time.`)
  if (order && order !== 'OBJECTID') lines.push(`  Its county file needs order: '${order}'`)

  const query = new URLSearchParams({ where: '1=1', outFields: '*', returnGeometry: 'false', f: 'json', ...(canPage(about) ? { resultRecordCount: String(SAMPLE) } : {}) })
  const { features } = await ask<{ features: Array<{ attributes: Properties }> }>(`${url}/query?${query}`, fetcher, pause, PAUSES)
  const dates = about.fields.filter((field) => field.type === 'esriFieldTypeDate').map((field) => field.name)
  const sample = features.slice(0, SAMPLE).map(({ attributes }) => ({ ...attributes, ...Object.fromEntries(dates.map((name) => [name, day(attributes[name])])) }))
  return [...lines, ...describeFields(about.fields.map((field) => field.name), sample)]
}

// ArcGIS gives a date as milliseconds since 1970.
const day = (time: unknown) => typeof time === 'number' ? new Date(time).toISOString().slice(0, 10) : ''

function describeService (url: string, about: About): string[] {
  if (!about.layers?.length) return ['There are no fields or layers here. A layer\'s address ends in /FeatureServer/<n> or /MapServer/<n>.']
  return ['This is a service, with these layers. Pick one and ask again with its address:', ...about.layers.map((layer) => `  ${layer.name}\n    ${url}/${layer.id}`)]
}

const canPage = (about: About) => about.advancedQueryCapabilities?.supportsPagination ?? about.supportsPagination ?? false

function whyNot (about: About, order: string | undefined): string[] {
  return [
    !/geojson/i.test(about.supportedQueryFormats ?? '') && 'it doesn\'t answer in GeoJSON.',
    !canPage(about) && 'it can\'t page, so it only ever gives its first features. Look for a download, or another copy of the layer.',
    !order && 'it has no ID field to page through in a steady order.'
  ].filter((problem) => problem !== false)
}

// What's in a list that came as a file: how many rows, and each column with a few of its values.
export function describeRows (name: string, rows: Iterable<Properties>): string[] {
  const sample: Properties[] = []
  let count = 0
  for (const row of rows) {
    if (++count <= SAMPLE) sample.push(row)
  }
  if (count === 0) return [`${name} has no rows. A list is text separated by commas or tabs, with a row of headings.`]
  return [`${name}: ${count.toLocaleString('en-US')} rows`, ...describeFields(Object.keys(sample[0]), sample)]
}

function describeFields (names: string[], sample: Properties[]): string[] {
  const width = Math.max(...names.map((name) => name.length))
  return ['', ...names.map((name) => `  ${name.padEnd(width)}  ${someValues(name, sample)}`)]
}

function someValues (name: string, sample: Properties[]): string {
  if (VOTER_COUNT.test(name)) return '(not shown)'
  const values = new Set(sample.map((row) => String(row[name] ?? '').trim().replace(/\s+/g, ' ')).filter(Boolean))
  if (values.size === 0) return `(blank in the first ${sample.length})`
  return [...values].slice(0, VALUES).map((value) => value.length > LONGEST ? value.slice(0, LONGEST) + '…' : value).join(' | ')
}
