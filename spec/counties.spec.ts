import { describe, expect, it } from 'vitest'
import yuma from '../counties/az-027-yuma.ts'
import inyo from '../counties/ca-027-inyo.ts'
import monterey from '../counties/ca-053-monterey.ts'
import washoe from '../counties/nv-031-washoe.ts'
import { countyNames, loadCounty } from '../src/counties.ts'
import { text, withoutUnit } from '../src/county.ts'

describe('countyNames', () => {
  it('lists every file in counties/', () => {
    expect(countyNames()).toEqual(['az-027-yuma', 'ca-027-inyo', 'ca-053-monterey', 'nv-031-washoe'])
  })
})

describe('loadCounty', () => {
  it('reads each county, whose file is named for its state and code', async () => {
    expect((await Promise.all(countyNames().map((name) => loadCounty(name)))).map((c) => c.name)).toEqual(['Yuma County', 'Inyo County', 'Monterey County', 'Washoe County'])
  })

  it('stops at a copied file that still has the other county\'s code', async () => {
    await expect(loadCounty('nv-510-copied', new URL('./fixtures/', import.meta.url))).rejects.toThrow('counties/nv-510-copied.ts says it\'s Washoe County, nv-031.')
  })
})

describe('Inyo County', () => {
  it('splits a one-line address', () => {
    expect(inyo.addresses.read({ FULL_ADDR: '350 W MARKET ST', zipcode: '93522' })).toEqual({ number: 350, street: 'W MARKET ST', zip: '93522' })
  })

  it('reads nothing from an address with no house number', () => {
    expect(inyo.addresses.read({ FULL_ADDR: 'MARKET ST', zipcode: '93522' })).toBeUndefined()
  })

  it('takes the precinct from each address, matching the outlines\' numbers', () => {
    expect([inyo.addresses.precinct!({ elec_prec: '5031' }), inyo.precincts.number({ precinct: 5031 })]).toEqual(['5031', '5031'])
  })

  it('has no precinct for an address without one', () => {
    expect(inyo.addresses.precinct!({ elec_prec: null })).toBeUndefined()
  })
})

describe('Monterey County', () => {
  it('puts the street back together from its parts', () => {
    expect(monterey.addresses.read({ NUMBER_: '226', PREFIX: null, STREET: 'LAUREL', SUFFIX: 'AVENUE', ZIP: '93950' })).toEqual({ number: 226, street: 'LAUREL AVENUE', zip: '93950' })
  })

  it('reads its precinct numbers, letters and all', () => {
    expect(monterey.precincts.number({ precinct: '1S10011' })).toBe('1S10011')
  })
})

describe('Washoe County', () => {
  it('puts the street back together from its parts', () => {
    expect(washoe.addresses.read({ ADDNUM: 823, ADDNUMSUF: 'A', STDIRPRE: null, STREET: 'MOUNT ROSE', STTYPE: 'HWY', STDIRSUF: null, ZIP: '89451' }))
      .toEqual({ number: 823, street: 'MOUNT ROSE HWY', zip: '89451' })
  })

  it('reads its precinct numbers', () => {
    expect(washoe.precincts.number({ PRECINCT: 9409 })).toBe('9409')
  })
})

describe('Yuma County', () => {
  it('splits a one-line address, leaving out the town', () => {
    expect(yuma.addresses.read({ OriginalAd: '573 E 12TH ST SOMERTON 85350' })).toEqual({ number: 573, street: 'E 12TH ST', zip: '85350' })
  })

  it('reads nothing from a line it can\'t split', () => {
    expect(yuma.addresses.read({ OriginalAd: 'E 12TH ST' })).toBeUndefined()
  })

  it('takes the precinct from each address, matching the outlines\' numbers', () => {
    expect([yuma.addresses.precinct!({ Precinct: 'PRECINCT 037' }), yuma.precincts.number({ CODE: '037' })]).toEqual(['037', '037'])
  })

  it('has no precinct for an address without one', () => {
    expect(yuma.addresses.precinct!({ Precinct: null })).toBeUndefined()
  })
})

describe('withoutUnit', () => {
  it('takes a unit off the end, named or not', () => {
    expect(['MAIN ST APT 4', 'Main St, Unit B', 'MAIN ST #4', 'MAIN ST 38', 'MAIN ST L', 'E LINE ST 5C'].map(withoutUnit))
      .toEqual(['MAIN ST', 'Main St', 'MAIN ST', 'MAIN ST', 'MAIN ST', 'E LINE ST'])
  })

  it('leaves a direction, and a number that is part of the name', () => {
    const whole = ['MAIN ST E', 'COUNTY RD 12', 'HIGHWAY 6', 'STATE ROUTE 28', 'AVENUE B', 'MAIN ST']
    expect(whole.map(withoutUnit)).toEqual(whole)
  })
})

describe('text', () => {
  it('trims text, turns numbers into text, and leaves anything else empty', () => {
    expect([text(' A '), text(42), text(null), text({})]).toEqual(['A', '42', '', ''])
  })
})
