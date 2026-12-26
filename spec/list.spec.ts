import { beforeEach, describe, expect, it } from 'vitest'
import { houseNumbers, readRows, streetExtract } from '../src/list.ts'

describe('readRows', () => {
  const read = (text: string, encoding: BufferEncoding = 'utf8') => [...readRows(Buffer.from(text, encoding))]

  it('reads a comma-separated file by its headings', () => {
    expect(read('"NUMBER","STREET"\r\n"5","MAIN ST"\r\n7,OAK ST\r\n')).toEqual([{ NUMBER: '5', STREET: 'MAIN ST' }, { NUMBER: '7', STREET: 'OAK ST' }])
  })

  it('keeps commas and quotes inside a quoted field, and empty fields in their places', () => {
    expect(read('A,B,C,D\n"5, rear",,"the ""old"" road",1\n')).toEqual([{ A: '5, rear', B: '', C: 'the "old" road', D: '1' }])
  })

  it('reads a tab-separated file, commas and all', () => {
    expect(read('NUMBER\tSTREET\n5\t MAIN ST, REAR \n')).toEqual([{ NUMBER: '5', STREET: 'MAIN ST, REAR' }])
  })

  it('leaves a field empty when its row is short', () => {
    expect(read('A\tB\n5\n')).toEqual([{ A: '5', B: '' }])
  })

  it('reads accents in UTF-8, and in the older Windows encoding', () => {
    expect([read('S\nCAÑON\n'), read('S\nCAÑON\n', 'latin1')]).toEqual([[{ S: 'CAÑON' }], [{ S: 'CAÑON' }]])
  })
})

describe('streetExtract', () => {
  let row: Record<string, string>

  beforeEach(() => {
    row = { PreDir: 'W', StreetName: 'MARKET', StreetType: 'ST', PostDir: '', SideCode: 'E', HouseNumLo: '350', HouseNumHi: '350', Zip: '93901-1234', PrecinctID: '1001' }
  })

  it('reads an address and its precinct', () => {
    expect(streetExtract(row)).toEqual({ number: 350, street: 'W MARKET ST', zip: '93901', precinct: '1001' })
  })

  it('reads headings that start with a letter or two for their type', () => {
    row = { sPreDir: 'W', szStreetName: 'MARKET', sStreetSuffix: 'ST', lHouseNumLo: '350', sZip: '93901', sPrecinctID: '1001' }
    expect(streetExtract(row)).toEqual({ number: 350, street: 'W MARKET ST', zip: '93901', precinct: '1001' })
  })

  it('reads a run of house numbers, with the side of the street they are on', () => {
    row.HouseNumHi = '360'
    expect(streetExtract(row)).toMatchObject({ number: 350, high: 360, side: 'even' })
  })
})

describe('houseNumbers', () => {
  it('is the one number for a single address', () => {
    expect(houseNumbers({ number: 5 })).toEqual([5])
  })

  it('is every other number for one side of the street', () => {
    expect(houseNumbers({ number: 5, high: 10, side: 'odd' })).toEqual([5, 7, 9])
  })

  it('is every number for both sides', () => {
    expect(houseNumbers({ number: 5, high: 8 })).toEqual([5, 6, 7, 8])
  })
})
