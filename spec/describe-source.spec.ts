import { beforeEach, describe, expect, it, vi } from 'vitest'
import { describeLayer, describeRows } from '../src/describe-source.ts'

describe('describeLayer', () => {
  const LAYER = 'https://example.test/arcgis/rest/services/Precincts/FeatureServer/0'
  let about: Record<string, unknown>
  let rows: Array<Record<string, unknown>>
  let fetcher: ReturnType<typeof vi.fn>
  let pause: ReturnType<typeof vi.fn>
  const lines = (address = LAYER) => describeLayer(address, fetcher as never, pause as never)

  beforeEach(() => {
    about = {
      name: 'Precincts',
      geometryType: 'esriGeometryPolygon',
      maxRecordCount: 2000,
      supportedQueryFormats: 'JSON, geoJSON, PBF',
      advancedQueryCapabilities: { supportsPagination: true },
      objectIdField: 'OBJECTID',
      fields: [{ name: 'OBJECTID', type: 'esriFieldTypeOID' }, { name: 'PREC', type: 'esriFieldTypeString' }]
    }
    rows = [{ OBJECTID: 1, PREC: '1001' }, { OBJECTID: 2, PREC: '1002' }]
    pause = vi.fn(async () => {}) // stub implementation
    // Stands in for the county's server, which answers three questions: what the layer is, how many features it has,
    // and the first of them.
    fetcher = vi.fn(async (url: string) => ({
      ok: true,
      status: 200,
      json: async () => {
        if (!url.includes('/query')) return about
        return url.includes('returnCountOnly') ? { count: 1234 } : { features: rows.map((attributes) => ({ attributes })) }
      }
    }))
  })

  it('says how much there is, that the build can read it, and what each field holds', async () => {
    expect(await lines()).toEqual([
      'Precincts: 1,234 outlines',
      '  The build can read it, up to 2,000 at a time.',
      '',
      '  OBJECTID  1 | 2',
      '  PREC      1001 | 1002'
    ])
  })

  it('takes the address with a slash or a question on the end', async () => {
    for (const end of ['/', '?f=json', '/query?where=1%3D1']) await lines(LAYER + end)
    expect(fetcher.mock.calls.filter(([url]) => url === `${LAYER}?f=json`)).toHaveLength(3)
  })

  context('when the ID field has another name', () => {
    beforeEach(() => {
      delete about.objectIdField
      about.fields = [{ name: 'fid', type: 'esriFieldTypeOID' }]
    })

    it('says the county file needs it', async () => {
      expect(await lines()).toContain('  Its county file needs order: \'fid\'')
    })
  })

  context('when an old server can\'t page or answer in GeoJSON', () => {
    beforeEach(() => {
      about = { name: 'Old', fields: [{ name: 'PREC', type: 'esriFieldTypeString' }] }
    })

    it('says plainly why the build can\'t read it, and still shows the fields', async () => {
      expect(await lines()).toEqual([
        'Old: 1,234 rows, with no location',
        '  ! The build can\'t read it: it doesn\'t answer in GeoJSON.',
        '  ! The build can\'t read it: it can\'t page, so it only ever gives its first features. Look for a download, or another copy of the layer.',
        '  ! The build can\'t read it: it has no ID field to page through in a steady order.',
        '',
        '  PREC  1001 | 1002'
      ])
    })
  })

  context('when a server says it can page the older way', () => {
    beforeEach(() => {
      delete about.advancedQueryCapabilities
      about.supportsPagination = true
    })

    it('says the build can read it', async () => {
      expect((await lines())[1]).toBe('  The build can read it, up to 2,000 at a time.')
    })
  })

  context('when a field holds dates', () => {
    beforeEach(() => {
      about.fields = [{ name: 'EDITED', type: 'esriFieldTypeDate' }]
      rows = [{ EDITED: null }, { EDITED: 1646265600000 }]
    })

    it('shows them as days', async () => {
      expect((await lines()).at(-1)).toBe('  EDITED  2022-03-03')
    })
  })

  context('when it\'s given a whole service', () => {
    beforeEach(() => {
      about = { layers: [{ id: 1, name: 'Precincts' }, { id: 4, name: 'Districts' }] }
    })

    it('lists the layers to choose from', async () => {
      expect((await lines('https://example.test/FeatureServer/')).slice(1)).toEqual([
        '  Precincts\n    https://example.test/FeatureServer/1',
        '  Districts\n    https://example.test/FeatureServer/4'
      ])
    })
  })

  context('when there is no layer there', () => {
    beforeEach(() => {
      about = { currentVersion: 11 }
    })

    it('says what a layer\'s address looks like', async () => {
      expect(await lines()).toEqual(['There are no fields or layers here. A layer\'s address ends in /FeatureServer/<n> or /MapServer/<n>.'])
    })
  })

  context('when the server doesn\'t answer', () => {
    beforeEach(() => {
      fetcher.mockResolvedValue({ ok: false, status: 503 })
    })

    it('asks again only once, since someone is waiting', async () => {
      await expect(lines()).rejects.toThrow(`503 from ${LAYER}`)
      expect(pause.mock.calls).toEqual([[2]])
    })
  })
})

describe('describeRows', () => {
  const describeRow = (row: Record<string, string>) => describeRows('list.csv', [row]).at(-1)

  it('counts every row, and shows three different values from the first ones', () => {
    const rows = Array.from({ length: 1200 }, (_, i) => ({ STREET: 'MAIN ST', NUMBER: String(i) }))
    expect(describeRows('list.csv', rows)).toEqual(['list.csv: 1,200 rows', '', '  STREET  MAIN ST', '  NUMBER  0 | 1 | 2'])
  })

  it('says when a column is blank', () => {
    expect(describeRow({ UNIT: ' ' })).toBe('  UNIT  (blank in the first 1)')
  })

  it('cuts a long value short, on one line', () => {
    expect(describeRow({ NOTE: 'a\nb' + 'c'.repeat(60) })).toBe(`  NOTE  a b${'c'.repeat(37)}…`)
  })

  it('names a column of voter counts without its values', () => {
    expect(describeRow({ ActiveVoterCount: '4' })).toBe('  ActiveVoterCount  (not shown)')
  })

  it('says when there are no rows', () => {
    expect(describeRows('photo.jpg', [])[0]).toMatch(/^photo.jpg has no rows/)
  })
})
