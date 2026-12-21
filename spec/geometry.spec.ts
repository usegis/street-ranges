import type { MultiPolygon, Polygon } from 'geojson'
import { beforeEach, describe, expect, it } from 'vitest'
import { inShape, isArea, PrecinctMap, rounded } from '../src/geometry.ts'

// A 10 by 10 square with a 2 by 2 hole in the middle, and a second square to its east sharing its edge.
const WEST: Polygon = {
  type: 'Polygon',
  coordinates: [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]], [[4, 4], [6, 4], [6, 6], [4, 6], [4, 4]]]
}
const EAST: Polygon = { type: 'Polygon', coordinates: [[[10, 0], [20, 0], [20, 10], [10, 10], [10, 0]]] }

describe('inShape', () => {
  it('is true inside the outline', () => {
    expect(inShape([2, 2], WEST)).toBe(true)
  })

  it('is false inside a hole', () => {
    expect(inShape([5, 5], WEST)).toBe(false)
  })

  it('is false outside', () => {
    expect(inShape([15, 5], WEST)).toBe(false)
  })

  context('with a precinct in two pieces', () => {
    const pieces: MultiPolygon = { type: 'MultiPolygon', coordinates: [WEST.coordinates, EAST.coordinates] }

    it('is true in either piece', () => {
      expect([inShape([2, 2], pieces), inShape([15, 5], pieces)]).toEqual([true, true])
    })
  })
})

describe('isArea', () => {
  it('takes polygons and leaves out points and missing shapes', () => {
    expect([isArea(WEST), isArea({ type: 'Point', coordinates: [0, 0] }), isArea(null)]).toEqual([true, false, false])
  })
})

describe('PrecinctMap', () => {
  let map: PrecinctMap

  beforeEach(() => {
    map = new PrecinctMap(new Map([['101', WEST], ['102', EAST]]))
  })

  it('finds the one precinct around a point', () => {
    expect(map.precinctsAt([15, 5])).toEqual(['102'])
  })

  it('finds none past every outline', () => {
    expect(map.precinctsAt([30, 5])).toEqual([])
  })

  context('when outlines overlap', () => {
    beforeEach(() => {
      map = new PrecinctMap(new Map([['101', WEST], ['103', { type: 'Polygon', coordinates: [[[8, 0], [12, 0], [12, 10], [8, 10], [8, 0]]] }]]))
    })

    it('finds both', () => {
      expect(map.precinctsAt([9, 5])).toEqual(['101', '103'])
    })
  })
})

describe('rounded', () => {
  it('rounds to 5 decimals and drops a point that lands on the one before it', () => {
    const shape: Polygon = { type: 'Polygon', coordinates: [[[0.123456, 1], [0.123457, 1], [2, 2], [0.123456, 1]]] }
    expect(rounded(shape).coordinates).toEqual([[[0.12346, 1], [2, 2], [0.12346, 1]]])
  })

  it('keeps each piece of a precinct in two pieces', () => {
    expect(rounded({ type: 'MultiPolygon', coordinates: [EAST.coordinates] })).toEqual({ type: 'MultiPolygon', coordinates: [EAST.coordinates] })
  })
})
