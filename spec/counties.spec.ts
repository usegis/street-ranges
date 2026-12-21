import { describe, expect, it } from 'vitest'
import { yuma } from '../counties/az-027-yuma.ts'
import { washoe } from '../counties/nv-031-washoe.ts'
import { text } from '../src/county.ts'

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

describe('text', () => {
  it('trims text, turns numbers into text, and leaves anything else empty', () => {
    expect([text(' A '), text(42), text(null), text({})]).toEqual(['A', '42', '', ''])
  })
})
