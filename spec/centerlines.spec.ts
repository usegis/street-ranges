import type { Geometry } from 'geojson'
import { beforeEach, describe, expect, it } from 'vitest'
import { beside, housesAlong, SETBACK, type House } from '../src/centerlines.ts'
import type { RoadSide } from '../src/county.ts'

const METERS = 111_320
const NONE: RoadSide = { from: 0, to: 0, street: 'MAIN ST', zip: '89402' }

// A block of road at the equator, 1,000 meters long, drawn from west to east. North is on its left.
const BLOCK: Geometry = { type: 'LineString', coordinates: [[0, 0], [1000 / METERS, 0]] }

describe('housesAlong', () => {
  let geometry: Geometry | null
  let left: RoadSide
  let right: RoadSide
  let houses: House[]

  const numbers = () => houses.map(({ properties }) => properties.number)
  const meters = () => houses.map(({ geometry: point }) => point!.coordinates.map((degrees) => Math.round(degrees * METERS)))

  beforeEach(() => {
    geometry = BLOCK
    left = { ...NONE, from: 101, to: 107, side: 'odd' }
    right = NONE
  })

  const run = () => { houses = [...housesAlong([{ type: 'Feature', properties: {}, geometry }], () => ({ left, right }))] }

  context('with houses on the left', () => {
    beforeEach(run)

    it('lists each house number with its street and zipcode', () => {
      expect(houses[0].properties).toEqual({ number: 101, street: 'MAIN ST', zip: '89402' })
      expect(numbers()).toEqual([101, 103, 105, 107])
    })

    it('spaces them evenly, back from the road and clear of the corners', () => {
      expect(meters()).toEqual([[125, SETBACK], [375, SETBACK], [625, SETBACK], [875, SETBACK]])
    })
  })

  context('with houses on the right, counting down', () => {
    beforeEach(() => {
      [left, right] = [NONE, { ...NONE, from: 4, to: 2, side: 'even' }]
      run()
    })

    it('starts from the high number, on the other side of the road', () => {
      expect(numbers()).toEqual([4, 2])
      expect(meters()).toEqual([[250, -SETBACK], [750, -SETBACK]])
    })
  })

  context('with odd and even numbers on one side', () => {
    beforeEach(() => {
      left = { ...NONE, from: 1, to: 4 }
      run()
    })

    it('lists them all', () => {
      expect(numbers()).toEqual([1, 2, 3, 4])
    })
  })

  context('with a road in two pieces', () => {
    beforeEach(() => {
      geometry = { type: 'MultiLineString', coordinates: [[[0, 0], [500 / METERS, 0]], [[500 / METERS, 0], [1000 / METERS, 0]]] }
      run()
    })

    it('follows one piece into the next', () => {
      expect(meters()).toEqual([[125, SETBACK], [375, SETBACK], [625, SETBACK], [875, SETBACK]])
    })
  })

  context('with nothing drawn', () => {
    beforeEach(() => {
      geometry = null
      run()
    })

    it('lists the numbers with no location', () => {
      expect(houses.map((house) => house.geometry)).toEqual([null, null, null, null])
    })
  })
})

describe('beside', () => {
  it('measures in meters away from the equator, where degrees of longitude are shorter', () => {
    const [x] = beside([[0, 60], [0, 60.01]], 0.5, 'left')!
    expect(x * METERS * Math.cos(60 * Math.PI / 180)).toBeCloseTo(-SETBACK)
  })

  it('has no spot beside a line with no length', () => {
    expect(beside([[1, 1], [1, 1]], 0.5, 'left')).toBeNull()
  })
})
