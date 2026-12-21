import type { MultiPolygon, Polygon, Position } from 'geojson'
import { beforeEach, describe, expect, it } from 'vitest'
import { areas, describePrecincts, distanceToLine, highway, water, words, type Tiger } from '../src/describe.ts'
import type { TigerShape } from '../src/tiger.ts'

// A box from west to east, a degree tall, drawn clockwise as a shapefile draws an outline.
const box = (west: number, east: number, south = 0, north = 1): Position[] => [[west, south], [west, north], [east, north], [east, south], [west, south]]
const area = (ring: Position[]): Polygon => ({ type: 'Polygon', coordinates: [ring] })
const road = (FULLNAME: string, line: Position[], MTFCC = 'S1400'): TigerShape => ({ fields: { FULLNAME, MTFCC }, parts: [line] })
const place = (NAME: string, ring: Position[]): TigerShape => ({ fields: { GEOID: NAME, NAME }, parts: [ring] })
const lake = (FULLNAME: string, ring: Position[]): TigerShape => ({ fields: { FULLNAME }, parts: [ring] })

describe('highway', () => {
  it('names a US or state route as a highway', () => {
    expect(['US Hwy 395', 'State Rte 445', 'State Hwy 341 N'].map(highway)).toEqual(['Highway 395', 'Highway 445', 'Highway 341'])
  })

  it('names an interstate', () => {
    expect(highway('I- 80')).toBe('Interstate 80')
  })

  it('leaves out any other road', () => {
    expect(highway('State St')).toBeUndefined()
  })
})

describe('water', () => {
  it('spells out the words TIGER shortens', () => {
    expect(water('Marlette Lk')).toBe('Marlette Lake')
  })
})

describe('words', () => {
  it('joins two names with and', () => {
    expect(words(['Reno', 'Sparks'])).toBe('Reno and Sparks')
  })

  it('puts commas between three', () => {
    expect(words(['A St', 'B St', 'C St'])).toBe('A St, B St and C St')
  })

  it('is one name alone, or nothing', () => {
    expect([words(['Reno']), words([])]).toEqual(['Reno', ''])
  })
})

describe('distanceToLine', () => {
  it('measures to the nearest point along the line, not its nearest corner', () => {
    expect(distanceToLine([5, 3], [[0, 0], [10, 0]])).toBe(3)
  })

  it('measures past an end to the end itself', () => {
    expect(distanceToLine([13, 4], [[0, 0], [10, 0]])).toBe(5)
  })

  it('measures to a line of one point, or of two in the same place', () => {
    expect([distanceToLine([3, 4], [[0, 0]]), distanceToLine([3, 4], [[0, 0], [0, 0]])]).toEqual([5, 5])
  })
})

describe('areas', () => {
  it('puts a hole in the outline before it', () => {
    const hole = [[4, 4], [6, 4], [6, 6], [4, 6], [4, 4]]
    expect(areas([box(0, 10, 0, 10), hole])).toEqual([{ type: 'Polygon', coordinates: [box(0, 10, 0, 10), hole] }])
  })

  it('makes each outline its own polygon', () => {
    expect(areas([box(0, 1), box(2, 3)])).toHaveLength(2)
  })

  it('takes a first ring as an outline, whichever way it\'s drawn', () => {
    expect(areas([[...box(0, 1)].reverse()])).toHaveLength(1)
  })
})

describe('describePrecincts', () => {
  let shapes: Map<string, Polygon | MultiPolygon>
  let tiger: Tiger
  const described = () => describePrecincts(shapes, tiger)

  // Two precincts side by side, 1 and 2, in the town of Reno, with the open land of 3 to the north.
  beforeEach(() => {
    shapes = new Map([['1', area(box(0, 1))], ['2', area(box(1, 2))], ['3', area(box(0, 2, 1, 2))]])
    tiger = { places: [place('Reno', box(0, 2))], roads: [], water: [] }
  })

  context('with streets inside each precinct', () => {
    beforeEach(() => {
      tiger.roads = [road('Plumas St', [[0.1, 0.5], [0.9, 0.5]]), road('Mt Rose St', [[0.5, 0.1], [0.5, 0.4]]), road('Kietzke Ln', [[1.1, 0.5], [1.9, 0.5]])]
    })

    it('names each by its town and its streets', () => {
      expect(described().get('1')).toBe('Reno, near Plumas St and Mt Rose St')
    })

    it('names a street for the precinct it\'s in, not its neighbor', () => {
      expect(described().get('2')).toBe('Reno, near Kietzke Ln')
    })

    it('leaves out a second spelling of a street', () => {
      tiger.roads.push(road('Mt  Rose St', [[0.6, 0.1], [0.6, 0.4]]), road('Mtrose St', [[0.7, 0.1], [0.7, 0.4]]))
      expect(described().get('1')).toBe('Reno, near Plumas St and Mt Rose St')
    })
  })

  context('with a street that runs mostly through the next precinct', () => {
    beforeEach(() => {
      tiger.roads = [road('Moana Ln', [[0.8, 0.5], [1.9, 0.5]]), road('Plumb Ln', [[0.2, 0.2], [0.4, 0.2]])]
    })

    it('names the precinct for its own street first', () => {
      expect(described().get('1')).toBe('Reno, near Plumb Ln and Moana Ln')
    })
  })

  context('with highways, freeway ramps, forest routes and roads without names', () => {
    beforeEach(() => {
      tiger.roads = [road('US Hwy 395', [[0.1, 0.5], [0.9, 0.5]], 'S1200'), road('Virginia St', [[0.1, 0.2], [0.9, 0.2]], 'S1200'),
        road('I- 80 Ramp', [[0.1, 0.8], [0.9, 0.8]], 'S1630'), road('Forest Rte 12', [[0.1, 0.7], [0.9, 0.7]]),
        road('Un Aly', [[0.1, 0.3], [0.9, 0.3]]), road('Os001', [[0.1, 0.4], [0.9, 0.4]])]
    })

    it('names the highway and leaves out the rest', () => {
      expect(described().get('1')).toBe('Reno, near Highway 395')
    })
  })

  context('with a lake', () => {
    beforeEach(() => {
      tiger.water = [lake('Virginia Lk', box(0.2, 0.8, 0.2, 0.8)), lake('', box(0.1, 0.9, 0.1, 0.9)), lake('Pyramid Lk', box(10, 11))]
    })

    it('names the lake, spelled out', () => {
      expect(described().get('1')).toBe('Reno, near Virginia Lake')
    })
  })

  context('outside any town', () => {
    beforeEach(() => {
      tiger.places = []
      tiger.roads = [road('Pyramid Way', [[0.1, 0.5], [0.9, 0.5]]), road('Sunset Dr', [[0.1, 0.2], [0.9, 0.2]]),
        road('Wedekind Rd', [[0.1, 0.8], [0.9, 0.8]]), road('Rock Blvd', [[0.2, 0.3], [0.3, 0.3]])]
    })

    it('names three streets instead of two', () => {
      expect(described().get('1')).toBe('Pyramid Way, Sunset Dr and Wedekind Rd')
    })
  })

  context('with no road inside, only one along its edge', () => {
    beforeEach(() => {
      tiger.roads = [road('Kietzke Ln', [[1.00005, 0.1], [1.00005, 0.9]])]
    })

    it('names the precinct for the road along it', () => {
      expect(described().get('1')).toBe('Reno, along Kietzke Ln')
    })
  })

  context('too small for a road\'s samples to reach', () => {
    beforeEach(() => {
      shapes.set('4', { type: 'MultiPolygon', coordinates: [[box(5, 5.001)]] })
      tiger.places.push(place('Sparks', box(4, 6)))
      tiger.roads = [road('Kietzke Ln', [[1.1, 0.5], [1.9, 0.5]]), road('El Rancho Dr', [[5.002, 0], [5.002, 1]]),
        road('Un Aly', [[5.0011, 0], [5.0011, 1]]), road('Glendale Ave', [[5, 0], [5, 0]]), road('Greg St', [[3, 0.5]])]
    })

    it('names it for the town at its middle and the nearest road', () => {
      expect(described().get('4')).toBe('Sparks, near El Rancho Dr')
    })

    context('and outside any town', () => {
      beforeEach(() => {
        tiger.places.pop()
      })

      it('names it for the nearest road alone', () => {
        expect(described().get('4')).toBe('El Rancho Dr')
      })
    })
  })

  context('with no roads at all', () => {
    it('names a precinct for its town alone', () => {
      expect(described().get('1')).toBe('Reno')
    })

    it('leaves a precinct outside any town without a description', () => {
      tiger.places = []
      expect(described().has('1')).toBe(false)
    })
  })

  it('describes nothing when there are no outlines', () => {
    shapes = new Map()
    expect(described().size).toBe(0)
  })
})
