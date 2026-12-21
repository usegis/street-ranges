import { beforeEach, describe, expect, it } from 'vitest'
import { Homes, MAX_GAP, toRanges } from '../src/ranges.ts'

describe('toRanges', () => {
  let homes: Homes
  const ranges = () => toRanges(homes).get('89451')?.['LAKESHORE BLVD']

  beforeEach(() => {
    homes = new Homes()
    for (const number of [101, 103, 105]) homes.add('89451', 'LAKESHORE BLVD', number, '319401')
  })

  it('makes one range of neighbors in one precinct', () => {
    expect(ranges()).toEqual([[101, 105, '319401']])
  })

  context('with the other side of the street', () => {
    beforeEach(() => {
      for (const number of [100, 102]) homes.add('89451', 'LAKESHORE BLVD', number, '319402')
    })

    it('keeps each side apart, even and odd', () => {
      expect(ranges()).toEqual([[100, 102, '319402'], [101, 105, '319401']])
    })
  })

  context('when the next number is in another precinct', () => {
    beforeEach(() => {
      homes.add('89451', 'LAKESHORE BLVD', 107, '319402')
      homes.add('89451', 'LAKESHORE BLVD', 109, '319401')
    })

    it('starts a new range each time the precinct changes', () => {
      expect(ranges()).toEqual([[101, 105, '319401'], [107, 107, '319402'], [109, 109, '319401']])
    })
  })

  context('when the next number is far along the street', () => {
    beforeEach(() => {
      homes.add('89451', 'LAKESHORE BLVD', 105 + MAX_GAP + 2, '319401')
    })

    it('leaves the gap out', () => {
      expect(ranges()).toEqual([[101, 105, '319401'], [207, 207, '319401']])
    })
  })

  context('when one address is listed in two precincts', () => {
    beforeEach(() => {
      homes.add('89451', 'LAKESHORE BLVD', 103, '319402')
      homes.add('89451', 'LAKESHORE BLVD', 103, '319402')
    })

    it('gives it a range of its own naming both, the one with more entries first', () => {
      expect(ranges()).toEqual([[101, 101, '319401'], [103, 103, '319402', '319401'], [105, 105, '319401']])
    })
  })

  context('with streets in two zipcodes', () => {
    beforeEach(() => {
      homes.add('89402', 'STATE ROUTE 28', 2, '319501')
    })

    it('files each under its own zipcode', () => {
      expect([...toRanges(homes).keys()].sort()).toEqual(['89402', '89451'])
    })
  })
})
