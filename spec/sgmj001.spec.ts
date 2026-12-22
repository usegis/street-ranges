import { beforeEach, describe, expect, it } from 'vitest'
import { justBeforeEach } from 'penultimate'
import { HEADER, readExtract, toCsv } from '../src/sgmj001.ts'

// A made-up county's extract, in DFM's own tab-separated layout: one line per address.
const DFM = ['sPreDir', 'szStreetName', 'sStreetSuffix', 'sPostDir', 'lHouseNumLo', 'sZip', 'sPrecinctID', 'szAddrTypeDesc']
const line = (...values: string[]) => values.join('\t')

describe('converting a street extract to ranges', () => {
  let lines: string[]
  let csv: string
  const rows = () => csv.trim().split('\n').slice(1)

  beforeEach(() => {
    lines = [
      line(...DFM),
      line('', 'Juniper', 'Ln  ', '', '101', '95999', '1001  ', 'Valid Residence'),
      line('', 'Juniper', 'Ln  ', '', '103', '95999-1234', '1001  '),
      line('', 'Juniper', 'Ln  ', '', '102', '95999', '1002  ', 'Valid Residence')
    ]
  })

  justBeforeEach(() => { csv = toCsv(readExtract(lines.join('\r\n'))) })

  it('starts with the street detail columns', () => {
    expect(csv.split('\n')[0]).toBe(HEADER)
  })

  it('writes a range for each side of the street, in capitals, with a five-digit zipcode, even from a short line', () => {
    expect(rows()).toEqual(['JUNIPER,LN,--,95999,101,103,O,1001', 'JUNIPER,LN,--,95999,102,102,E,1002'])
  })

  context('with a direction before or after the name', () => {
    beforeEach(() => {
      lines.push(line('N', 'Pine', 'St', '', '5', '95999', '1001', 'Valid Residence'))
      lines.push(line('', 'Civic Center', 'Dr', 'W', '7', '95999', '1001', 'Valid Residence'))
    })

    it('puts each on its side of the dashes', () => {
      expect(rows()).toContain('PINE,ST,N--,95999,5,5,O,1001')
      expect(rows()).toContain('CIVIC CENTER,DR,--W,95999,7,7,O,1001')
    })
  })

  context('with lines that are not a home with a number and a precinct', () => {
    beforeEach(() => {
      lines.push(line('', 'Juniper', 'Ln', '', '105', '95999', '1001', 'Mail Drop'))
      lines.push(line('', 'Juniper', 'Ln', '', '0', '95999', '1001', 'Valid Residence'))
      lines.push(line('', 'Juniper', 'Ln', '', '', '95999', '1001', 'Valid Residence'))
      lines.push(line('', 'Juniper', 'Ln', '', '107', '95999', '', 'Valid Residence'))
      lines.push('')
    })

    it('leaves them out', () => {
      expect(rows()).toEqual(['JUNIPER,LN,--,95999,101,103,O,1001', 'JUNIPER,LN,--,95999,102,102,E,1002'])
    })
  })

  context('with a row that covers a run of house numbers', () => {
    const span = (side: string, low: string, high: string) =>
      ['', 'Pine', 'St', '', low, '95999', '1001', 'Valid Residence', high, side].join('\t')

    beforeEach(() => { lines = [line(...DFM, 'lHouseNumHi', 'sSideCode')] })

    context('on one side of the street', () => {
      beforeEach(() => { lines.push(span('O', '221', '231'), span('E', '310', '314')) })

      it('writes the whole run on that side only', () => {
        expect(rows()).toEqual(['PINE,ST,--,95999,221,231,O,1001', 'PINE,ST,--,95999,310,314,E,1001'])
      })
    })

    context('on both sides of the street', () => {
      beforeEach(() => { lines.push(span('B', '1', '6')) })

      it('writes a range for each side', () => {
        expect(rows()).toEqual(['PINE,ST,--,95999,1,5,O,1001', 'PINE,ST,--,95999,2,6,E,1001'])
      })
    })

    context('when the high number is blank or zero', () => {
      beforeEach(() => { lines.push(span('O', '7', ''), span('E', '8', '0')) })

      it('reads only the low number', () => {
        expect(rows()).toEqual(['PINE,ST,--,95999,7,7,O,1001', 'PINE,ST,--,95999,8,8,E,1001'])
      })
    })
  })

  context('with a precinct divided into portions', () => {
    const PORTIONS = [...DFM.slice(0, 6), 'szParcel', 'szGISID', 'sPrecinctID', 'sPrecinctPortion', 'szPrecinctName']

    beforeEach(() => {
      lines = [
        line(...PORTIONS),
        line('', 'Pine', 'St', '', '5', '95999', '', '', '1010', '1', 'Town A'),
        line('', 'Pine', 'St', '', '7', '95999', '', '', '1010', '2', 'Town B'),
        line('', 'Pine', 'St', '', '9', '95999', '\t999-000-001', '', '1010', '2', 'Town B'),
        line('', 'Pine', 'St', '', '11', '95999', '', '', '1020', '', 'Town C')
      ]
    })

    it('leaves the portion out', () => {
      expect(rows()).toEqual(['PINE,ST,--,95999,5,9,O,1010', 'PINE,ST,--,95999,11,11,O,1020'])
    })

    context('when asked for portions', () => {
      justBeforeEach(() => { csv = toCsv(readExtract(lines.join('\r\n'), { portions: true })) })

      it('names each precinct with its portion, if it has one, even on a line shifted by a stray tab', () => {
        expect(rows()).toEqual([
          'PINE,ST,--,95999,5,5,O,1010-1', 'PINE,ST,--,95999,7,9,O,1010-2', 'PINE,ST,--,95999,11,11,O,1020'
        ])
      })
    })
  })

  context('when a stray tab in the parcel number shifts the columns after it', () => {
    const PARCEL = ['sPreDir', 'szStreetName', 'sStreetSuffix', 'sPostDir', 'lHouseNumLo', 'sZip', 'szParcel', 'szGISID',
      'sPrecinctID', 'szPrecinctName']

    beforeEach(() => {
      lines = [line(...PARCEL), line('', 'Pine', 'St', '', '5', '95999', '\t999-000-001', '', '1001', 'Town A')]
    })

    it('reads the precinct from where it landed', () => {
      expect(rows()).toEqual(['PINE,ST,--,95999,5,5,O,1001'])
    })
  })

  context('when the county lists an address in two precincts', () => {
    beforeEach(() => {
      lines.push(line('', 'Juniper', 'Ln', '', '103', '95999', '1003', 'Valid Residence'))
      lines.push(line('', 'Juniper', 'Ln', '', '103', '95999', '1003', 'Valid Residence'))
    })

    it('writes the address once for each precinct', () => {
      expect(rows()).toContain('JUNIPER,LN,--,95999,103,103,O,1003')
      expect(rows()).toContain('JUNIPER,LN,--,95999,103,103,O,1001')
    })
  })

  context('from an export with plain column names, commas and quotes', () => {
    beforeEach(() => {
      lines = [
        '"PreDir","StreetName","StreetType","PostDir","HouseNumLo","Zip","PrecinctID"',
        ',"Highway 1, Ridge",,,"200","95999","2001"',
        ',"The ""Y""","Rd",,"9","95999","2001"'
      ]
    })

    it('reads it the same way, quoting a name with a comma or a quote', () => {
      expect(rows()).toEqual(['"HIGHWAY 1, RIDGE",,--,95999,200,200,E,2001', '"THE ""Y""",RD,--,95999,9,9,O,2001'])
    })
  })

  context('from a file without the columns a range needs', () => {
    it('says which are missing', () => {
      expect(() => readExtract('StreetName,Zip\nJuniper,95999')).toThrow(
        'Not a street extract: no HouseNumLo, PrecinctID, PreDir, StreetType, PostDir column')
    })

    it('says so when asked for portions it lacks', () => {
      expect(() => readExtract(line(...DFM), { portions: true })).toThrow('Not a street extract: no PrecinctPortion column')
    })
  })
})
