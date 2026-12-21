import type { Position } from 'geojson'
import { inflateRawSync } from 'node:zlib'

// The Census Bureau's TIGER/Line files: every road, body of water and town in the country, one zip per layer for
// each county (roads, water) or state (places). Each zip holds a shapefile: a .shp with the shapes and a .dbf with
// a row of fields for each one, in the same order.
export const TIGER_YEAR = '2026'
export const TIGER_PAGE = 'https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.html'

// A layer's zip: places come by state ("32"), roads and water by state and county ("32031").
export const tigerUrl = (layer: 'place' | 'roads' | 'areawater', code: string) =>
  `https://www2.census.gov/geo/tiger/TIGER${TIGER_YEAR}/${layer.toUpperCase()}/tl_${TIGER_YEAR}_${code}_${layer}.zip`

// One file out of a zip, found through the zip's table of contents at its end. TIGER zips are deflated, the usual
// kind; a file stored as is comes out as is.
export function unzip (zip: Buffer, suffix: string): Buffer {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]))
  if (end < 0) throw new Error('not a zip file')
  let entry = zip.readUInt32LE(end + 16)
  for (let i = 0; i < zip.readUInt16LE(end + 10); i++) {
    const nameLength = zip.readUInt16LE(entry + 28)
    const name = zip.toString('utf8', entry + 46, entry + 46 + nameLength)
    if (name.endsWith(suffix)) {
      const local = zip.readUInt32LE(entry + 42)
      const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28)
      const data = zip.subarray(start, start + zip.readUInt32LE(entry + 20))
      return zip.readUInt16LE(entry + 10) === 8 ? inflateRawSync(data) : data
    }
    entry += 46 + nameLength + zip.readUInt16LE(entry + 30) + zip.readUInt16LE(entry + 32)
  }
  throw new Error(`no ${suffix} in the zip`)
}

// The rows of a .dbf table, each field as trimmed text. TIGER writes its .dbf files in UTF-8 (its .cpg says so).
export function readDbf (dbf: Buffer): Array<Record<string, string>> {
  const fields: Array<[string, number]> = []
  for (let at = 32; dbf[at] !== 0x0d; at += 32) {
    fields.push([dbf.toString('latin1', at, at + 11).replace(/\0.*$/, ''), dbf[at + 16]])
  }
  const rows: Array<Record<string, string>> = []
  const width = dbf.readUInt16LE(10)
  for (let i = 0, at = dbf.readUInt16LE(8); i < dbf.readUInt32LE(4); i++, at += width) {
    const row: Record<string, string> = {}
    let pos = at + 1
    for (const [name, size] of fields) {
      row[name] = dbf.toString('utf8', pos, pos + size).trim()
      pos += size
    }
    rows.push(row)
  }
  return rows
}

// Each shape in a .shp, as its parts: the pieces of a line, or the rings of an area. A shape with nothing drawn
// comes back with no parts, so the list still lines up with the .dbf's rows.
export function readShapes (shp: Buffer): Position[][][] {
  const shapes: Position[][][] = []
  for (let at = 100; at < shp.length; at += 8 + shp.readInt32BE(at + 4) * 2) {
    const record = at + 8
    if (shp.readInt32LE(record) === 0) {
      shapes.push([])
      continue
    }
    const parts = shp.readInt32LE(record + 36)
    const points = shp.readInt32LE(record + 40)
    const first = record + 44 + parts * 4
    const starts = Array.from({ length: parts }, (_, i) => shp.readInt32LE(record + 44 + i * 4))
    shapes.push(starts.map((start, i) => Array.from({ length: (starts[i + 1] ?? points) - start }, (_, j) =>
      [shp.readDoubleLE(first + (start + j) * 16), shp.readDoubleLE(first + (start + j) * 16 + 8)])))
  }
  return shapes
}

export interface TigerShape { fields: Record<string, string>, parts: Position[][] }

// A TIGER zip's shapes, each with its row of fields.
export function readLayerZip (zip: Buffer): TigerShape[] {
  const shapes = readShapes(unzip(zip, '.shp'))
  return readDbf(unzip(zip, '.dbf')).map((fields, i) => ({ fields, parts: shapes[i] }))
}
