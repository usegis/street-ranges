import type { Position } from 'geojson'
import { beforeEach, describe, expect, it } from 'vitest'
import { readDbf, readLayerZip, readShapes, tigerUrl, unzip } from '../src/tiger.ts'
import { zip } from './zip.ts'

// A .dbf table with text fields of the given widths.
function dbf (fields: Array<[string, number]>, rows: string[][]): Buffer {
  const width = 1 + fields.reduce((sum, [, size]) => sum + size, 0)
  const header = Buffer.alloc(32 + fields.length * 32 + 1)
  header.writeUInt32LE(rows.length, 4)
  header.writeUInt16LE(header.length, 8)
  header.writeUInt16LE(width, 10)
  fields.forEach(([name, size], i) => {
    header.write(name, 32 + i * 32, 'latin1')
    header[32 + i * 32 + 16] = size
  })
  header[header.length - 1] = 0x0d
  const records = rows.map((row) => {
    const record = Buffer.alloc(width, ' ')
    let pos = 1
    row.forEach((value, i) => {
      record.write(value, pos, 'utf8')
      pos += fields[i][1]
    })
    return record
  })
  return Buffer.concat([header, ...records])
}

// A .shp with one record for each shape: its parts, or nothing drawn when it has none.
function shp (shapes: Position[][][]): Buffer {
  const records = shapes.map((parts, n) => {
    const points = parts.flat()
    const content = Buffer.alloc(parts.length ? 44 + parts.length * 4 + points.length * 16 : 4)
    if (parts.length) {
      content.writeInt32LE(3, 0)
      content.writeInt32LE(parts.length, 36)
      content.writeInt32LE(points.length, 40)
      let start = 0
      parts.forEach((part, i) => {
        content.writeInt32LE(start, 44 + i * 4)
        start += part.length
      })
      points.forEach(([x, y], i) => {
        content.writeDoubleLE(x, 44 + parts.length * 4 + i * 16)
        content.writeDoubleLE(y, 44 + parts.length * 4 + i * 16 + 8)
      })
    }
    const header = Buffer.alloc(8)
    header.writeInt32BE(n + 1, 0)
    header.writeInt32BE(content.length / 2, 4)
    return Buffer.concat([header, content])
  })
  return Buffer.concat([Buffer.alloc(100), ...records])
}

describe('tigerUrl', () => {
  it('names a county layer by its state and county codes', () => {
    expect(tigerUrl('roads', '32031')).toBe('https://www2.census.gov/geo/tiger/TIGER2026/ROADS/tl_2026_32031_roads.zip')
  })

  it('names a state layer by its state code', () => {
    expect(tigerUrl('place', '04')).toBe('https://www2.census.gov/geo/tiger/TIGER2026/PLACE/tl_2026_04_place.zip')
  })
})

describe('unzip', () => {
  let file: Buffer

  context('with deflated files, as TIGER zips them', () => {
    beforeEach(() => {
      file = zip({ 'tl_2026_32_place.cpg': 'UTF-8', 'tl_2026_32_place.dbf': 'the table' })
    })

    it('reads the file whose name ends as asked', () => {
      expect(unzip(file, '.dbf').toString()).toBe('the table')
    })

    it('fails for a file the zip doesn\'t have', () => {
      expect(() => unzip(file, '.shp')).toThrow('no .shp in the zip')
    })
  })

  context('with a file stored as is', () => {
    beforeEach(() => {
      file = zip({ 'tl_2026_32_place.dbf': 'the table' }, true)
    })

    it('reads it as is', () => {
      expect(unzip(file, '.dbf').toString()).toBe('the table')
    })
  })

  it('fails for something that isn\'t a zip', () => {
    expect(() => unzip(Buffer.from('<html>Not Found</html>'), '.dbf')).toThrow('not a zip file')
  })
})

describe('readDbf', () => {
  it('reads each row\'s fields as trimmed text, in UTF-8', () => {
    expect(readDbf(dbf([['FULLNAME', 20], ['MTFCC', 5]], [['Cañon Rd', 'S1400'], ['I- 80', 'S1100']])))
      .toEqual([{ FULLNAME: 'Cañon Rd', MTFCC: 'S1400' }, { FULLNAME: 'I- 80', MTFCC: 'S1100' }])
  })
})

describe('readShapes', () => {
  it('reads each shape\'s parts in order', () => {
    expect(readShapes(shp([[[[0, 0], [1, 1]], [[2, 2], [3, 3], [4, 4]]]]))).toEqual([[[[0, 0], [1, 1]], [[2, 2], [3, 3], [4, 4]]]])
  })

  it('keeps a shape with nothing drawn as having no parts, so later shapes still line up with their rows', () => {
    expect(readShapes(shp([[], [[[0, 0], [1, 1]]]]))).toEqual([[], [[[0, 0], [1, 1]]]])
  })
})

describe('readLayerZip', () => {
  it('pairs each shape with its row of fields', () => {
    const file = zip({ 'tl_2026_32031_roads.shp': shp([[[[0, 0], [1, 1]]]]), 'tl_2026_32031_roads.dbf': dbf([['FULLNAME', 10]], [['Main St']]) })
    expect(readLayerZip(file)).toEqual([{ fields: { FULLNAME: 'Main St' }, parts: [[[0, 0], [1, 1]]] }])
  })
})
