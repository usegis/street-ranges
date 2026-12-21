import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readLayer } from '../src/arcgis.ts'

describe('readLayer', () => {
  let pages: unknown[]
  let fetcher: ReturnType<typeof vi.fn>
  const read = () => readLayer({ url: 'https://example.test/FeatureServer/3' }, false, fetcher as never)
  const feature = (id: number) => ({ type: 'Feature', id, properties: { OBJECTID: id }, geometry: null })

  beforeEach(() => {
    pages = [
      { type: 'FeatureCollection', features: [feature(1), feature(2)] },
      { type: 'FeatureCollection', features: [feature(3)] },
      { type: 'FeatureCollection', features: [] }
    ]
    // Stands in for the county's server: each call answers the next page.
    fetcher = vi.fn(async () => ({ ok: true, status: 200, json: async () => pages.shift() }))
  })

  it('reads every page until one comes back empty', async () => {
    expect((await read()).map((f) => f.id)).toEqual([1, 2, 3])
  })

  it('asks for each page after the features it has, in a steady order', async () => {
    await read()
    const urls = fetcher.mock.calls.map(([url]) => new URL(url as string).searchParams)
    expect(urls.map((q) => [q.get('resultOffset'), q.get('orderByFields'), q.get('outSR')])).toEqual([['0', 'OBJECTID', '4326'], ['2', 'OBJECTID', '4326'], ['3', 'OBJECTID', '4326']])
  })

  context('when the server says no', () => {
    beforeEach(() => {
      fetcher = vi.fn(async () => ({ ok: false, status: 503 }))
    })

    it('says which layer', async () => {
      await expect(read()).rejects.toThrow('503 from https://example.test/FeatureServer/3')
    })
  })

  context('when the query is wrong', () => {
    beforeEach(() => {
      pages = [{ error: { message: 'Invalid field: OBJECTID' } }]
    })

    it('passes on the message ArcGIS puts inside its reply', async () => {
      await expect(read()).rejects.toThrow('Invalid field: OBJECTID')
    })
  })
})
