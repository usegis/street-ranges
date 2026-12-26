import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PAUSES, readLayer } from '../src/arcgis.ts'

describe('readLayer', () => {
  let pages: unknown[]
  let fetcher: ReturnType<typeof vi.fn>
  let pause: ReturnType<typeof vi.fn>
  const read = () => readLayer({ url: 'https://example.test/FeatureServer/3', fields: ['ADDNUM', 'STREET'] }, false, fetcher as never, pause as never)
  const feature = (id: number) => ({ type: 'Feature', id, properties: { OBJECTID: id }, geometry: null })

  beforeEach(() => {
    pages = [
      { type: 'FeatureCollection', features: [feature(1), feature(2)] },
      { type: 'FeatureCollection', features: [feature(3)] },
      { type: 'FeatureCollection', features: [] }
    ]
    pause = vi.fn(async () => {}) // stub implementation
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

  it('asks only for the fields the county names', async () => {
    await read()
    expect(new URL(fetcher.mock.calls[0][0] as string).searchParams.get('outFields')).toBe('ADDNUM,STREET')
  })

  context('when a page fails once', () => {
    beforeEach(() => {
      fetcher.mockResolvedValueOnce({ ok: false, status: 503 })
    })

    it('pauses, asks again and reads every page', async () => {
      expect((await read()).map((f) => f.id)).toEqual([1, 2, 3])
      expect(pause.mock.calls).toEqual([[PAUSES[0]]])
    })
  })

  context('when the connection drops once', () => {
    beforeEach(() => {
      fetcher.mockRejectedValueOnce(new TypeError('fetch failed'))
    })

    it('reads every page all the same', async () => {
      expect((await read()).map((f) => f.id)).toEqual([1, 2, 3])
    })
  })

  context('when the server stays down', () => {
    beforeEach(() => {
      fetcher = vi.fn(async () => ({ ok: false, status: 503 }))
    })

    it('gives up after its last pause, and says which layer', async () => {
      await expect(read()).rejects.toThrow('503 from https://example.test/FeatureServer/3')
      expect(pause.mock.calls.flat()).toEqual(PAUSES)
    })
  })

  context('when ArcGIS puts a busy server\'s error inside its reply', () => {
    beforeEach(() => {
      pages.unshift({ error: { code: 500, message: 'Error performing query operation' } })
    })

    it('asks again', async () => {
      expect((await read()).map((f) => f.id)).toEqual([1, 2, 3])
    })
  })

  context('when the layer isn\'t there', () => {
    beforeEach(() => {
      fetcher = vi.fn(async () => ({ ok: false, status: 404 }))
    })

    it('says so without asking again', async () => {
      await expect(read()).rejects.toThrow('404 from https://example.test/FeatureServer/3')
      expect(fetcher).toHaveBeenCalledTimes(1)
    })
  })

  context('when the query is wrong', () => {
    beforeEach(() => {
      pages = [{ error: { code: 400, message: 'Invalid field: STREET' } }]
    })

    it('passes on the message ArcGIS puts inside its reply, without asking again', async () => {
      await expect(read()).rejects.toThrow('Invalid field: STREET')
      expect(fetcher).toHaveBeenCalledTimes(1)
    })
  })
})
