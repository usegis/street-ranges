import type { Polygon } from 'geojson'
import { beforeEach, describe, expect, it } from 'vitest'
import { build, disclaimer, FEW, type Built, type Features } from '../src/build.ts'
import { text, type County } from '../src/county.ts'

const square = (west: number, east: number): Polygon => ({ type: 'Polygon', coordinates: [[[west, 0], [east, 0], [east, 1], [west, 1], [west, 0]]] })
const outline = (number: string, geometry: Polygon) => ({ type: 'Feature' as const, properties: { PREC: number }, geometry })
const point = (address: string, x: number, more = {}) =>
  ({ type: 'Feature' as const, properties: { ADDRESS: address, ...more }, geometry: { type: 'Point' as const, coordinates: [x, 0.5] } })

// A made-up county with two precincts side by side, read the way a county config reads its layers.
const COUNTY: County = {
  state: 'nv',
  stateName: 'Nevada',
  stateFips: '32',
  fips: '031',
  name: 'Test County',
  precincts: { url: 'https://example.test/precincts', fields: ['PREC'], number: (p) => text(p.PREC) },
  addresses: {
    url: 'https://example.test/addresses',
    fields: ['ADDRESS'],
    read: (p) => {
      const line = text(p.ADDRESS).match(/^(\d+) (.+) (\d{5})$/)
      return line ? { number: Number(line[1]), street: line[2], zip: line[3] } : undefined
    }
  },
  notice: 'A demo county.'
}

describe('build', () => {
  let county: County
  let precincts: Features
  let addresses: Features
  let built: Built

  const file = (path: string) => built.files.get(path)
  const streets = (zip: string) => JSON.parse(file(`031/streets/${zip}.json`)!)

  beforeEach(() => {
    county = COUNTY
    precincts = [outline('8110', square(0, 1)), outline('8111', square(1, 2))]
    addresses = [point('5 State Route 28 89402', 0.5), point('7 State Route 28 89402', 0.6), point('9 State Route 28 89402', 1.5)]
    for (let i = 0; i < FEW; i++) addresses.push(point(`${100 + 2 * i} Lakeshore Blvd 89451`, 1.5))
  })

  const run = () => { built = build(county, precincts, addresses) }

  context('with address points', () => {
    beforeEach(run)

    it('places each address in the outline around it, with the street as the lookup spells it', () => {
      expect(streets('89402')).toEqual({ 'STATE ROUTE 28': [[5, 7, '0318110'], [9, 9, '0318111']] })
    })

    it('writes one range to a line', () => {
      expect(file('031/streets/89402.json')).toBe('{\n  "STATE ROUTE 28": [\n    [5, 7, "0318110"],\n    [9, 9, "0318111"]\n  ]\n}\n')
    })

    it('outlines each precinct in each zipcode it has addresses in', () => {
      expect(JSON.parse(file('031/shapes/89402.json')!).features.map((f: { id: string }) => f.id)).toEqual(['8110', '8111'])
      expect(JSON.parse(file('031/shapes/89451.json')!).features.map((f: { id: string }) => f.id)).toEqual(['8111'])
    })

    it('names one zipcode for each precinct, for links', () => {
      expect(JSON.parse(file('031/shapes/index.json')!)).toEqual({ 8110: '89402', 8111: '89402' })
    })

    it('lists the county and its zipcodes for index.json', () => {
      expect(built.entry).toEqual({ name: 'Test County', zipcodes: ['89402', '89451'] })
    })

    it('writes the disclaimer', () => {
      expect(file('031/DISCLAIMER.txt')).toBe(disclaimer(county))
    })

    it('counts every address placed', () => {
      expect([built.report.addresses, built.report.placed]).toEqual([23, 23])
    })

    it('lists each precinct with the zipcodes it has addresses in', () => {
      expect(built.precincts).toEqual(['8110', '8111'])
    })

    it('flags a zipcode with few addresses', () => {
      expect(built.report.fewHomes).toEqual([['89402', 3]])
    })
  })

  context('with road centerlines in place of address points', () => {
    const road = (from: number, to: number, x: number) =>
      ({ type: 'Feature' as const, properties: { from, to }, geometry: { type: 'LineString' as const, coordinates: [[x, 0.4], [x, 0.6]] } })

    beforeEach(() => {
      const none = { from: 0, to: 0, street: 'HIGHLAND AVE', zip: '89402' }
      county = { ...COUNTY, addresses: { url: 'https://example.test/roads', fields: ['from', 'to'], sides: (p) => ({ left: { ...none, from: Number(p.from), to: Number(p.to), side: 'even' }, right: none }) } }
      addresses = [road(200, 206, 0.5), road(204, 210, 1.5)]
      run()
    })

    it('places every house number along each road, naming both precincts for a number in two towns', () => {
      expect(streets('89402')).toEqual({ 'HIGHLAND AVE': [[200, 202, '0318110'], [204, 204, '0318110', '0318111'], [206, 206, '0318110', '0318111'], [208, 210, '0318111']] })
    })

    it('counts house numbers, not roads', () => {
      expect([built.report.addresses, built.report.placed]).toEqual([8, 8])
    })

    it('says where they came from', () => {
      expect(file('031/DISCLAIMER.txt')).toContain('Road centerlines: https://example.test/roads')
    })
  })

  context('with a county code that needs all three digits', () => {
    beforeEach(() => {
      county = { ...COUNTY, fips: '510' }
      run()
    })

    it('files the county under its code, which starts each precinct number', () => {
      expect(JSON.parse(file('510/streets/89402.json')!)).toEqual({ 'STATE ROUTE 28': [[5, 7, '5108110'], [9, 9, '5108111']] })
    })

    it('names its outlines by their number alone', () => {
      expect(JSON.parse(file('510/shapes/index.json')!)).toEqual({ 8110: '89402', 8111: '89402' })
    })
  })

  context('with addresses it can\'t use', () => {
    beforeEach(() => {
      addresses.push(point('State Route 28 89402', 0.5), point('0 State Route 28 89402', 0.5), point('11 State Route 28 89402', 5))
      addresses.push({ type: 'Feature', properties: { ADDRESS: '13 State Route 28 89402' }, geometry: null })
      run()
    })

    it('counts the ones it couldn\'t read', () => {
      expect(built.report.unreadable).toBe(2)
    })

    it('counts the ones outside every outline, including one with no point', () => {
      expect(built.report.outside).toBe(2)
    })
  })

  context('where two outlines overlap', () => {
    beforeEach(() => {
      precincts.push(outline('8112', square(0.4, 0.55)))
      run()
    })

    it('names both precincts for an address in the overlap', () => {
      expect(streets('89402')['STATE ROUTE 28']).toContainEqual([5, 5, '0318110', '0318112'])
    })

    it('counts the overlap and the range naming two', () => {
      expect([built.report.overlapping, built.report.split]).toEqual([1, 1])
    })
  })

  context('with outlines worth a look', () => {
    beforeEach(() => {
      precincts.push(outline('8111', square(2, 3)), outline('8111', square(3, 4)), outline('81-13', square(5, 6)), outline('', square(7, 8)))
      precincts.push({ type: 'Feature', properties: { PREC: '8114' }, geometry: { type: 'Point', coordinates: [9, 0] } })
      run()
    })

    it('joins a precinct drawn in more than one piece', () => {
      expect(JSON.parse(file('031/shapes/89451.json')!).features[0].geometry.type).toBe('MultiPolygon')
      expect(built.report.repeated).toEqual(['8111'])
    })

    it('lists outlines with no addresses', () => {
      expect(built.report.unused).toEqual(['81-13'])
    })

    it('lists precinct numbers with letters, dots or dashes', () => {
      expect(built.report.unusual).toEqual(['81-13'])
    })
  })

  context('with an attributed address layer', () => {
    beforeEach(() => {
      county = { ...COUNTY, addresses: { ...COUNTY.addresses, precinct: (p) => text(p.PRECINCT) || undefined } }
      precincts = [outline('001', square(0, 1))]
      addresses = [
        point('5 State Route 28 89402', 50, { PRECINCT: '001' }),
        point('7 State Route 28 89402', 50, { PRECINCT: '002' }),
        point('9 State Route 28 89402', 50)
      ]
      run()
    })

    it('takes each address\'s precinct from the county, wherever its point is', () => {
      expect(streets('89402')['STATE ROUTE 28']).toEqual([[5, 5, '031001'], [7, 7, '031002']])
    })

    it('has nothing to compare, with every point off the map', () => {
      expect(built.report.compared).toBe(0)
    })

    it('counts an address with no precinct as outside', () => {
      expect(built.report.outside).toBe(1)
    })

    it('names its outlines without the zeros in front, as the lookup does', () => {
      expect(JSON.parse(file('031/shapes/index.json')!)).toEqual({ 1: '89402' })
    })

    it('lists precincts with addresses but no outline', () => {
      expect(built.report.noOutline).toEqual(['002'])
    })
  })
})

describe('build, for an attributed layer with its points on the map', () => {
  let built: Built

  beforeEach(() => {
    const county = { ...COUNTY, addresses: { ...COUNTY.addresses, precinct: (p: Record<string, unknown>) => text(p.PRECINCT) || undefined } }
    built = build(county, [outline('1', square(0, 1)), outline('2', square(1, 2))], [
      point('5 Main St 89402', 0.5, { PRECINCT: '1' }),
      point('7 Main St 89402', 0.9, { PRECINCT: '2' }),
      point('9 Main St 89402', 0.9, { PRECINCT: '2' }),
      point('6 Oak St 89402', 1.1, { PRECINCT: '1' }),
      point('4 Elm St 89402', 1.1, { PRECINCT: '1' }),
      point('8 Oak St 89402', 1.5)
    ])
  })

  it('answers with the county\'s own precinct, wherever the map puts the point', () => {
    expect(JSON.parse(built.files.get('031/streets/89402.json')!)['MAIN ST']).toEqual([[5, 5, '0311'], [7, 9, '0312']])
  })

  it('counts where the two differ, by street, most first', () => {
    expect([built.report.compared, built.report.differ, built.report.differStreets]).toEqual([5, 4, [['MAIN ST 89402', 2], ['ELM ST 89402', 1], ['OAK ST 89402', 1]]])
  })

  it('places an address with no precinct of its own on the map', () => {
    expect(JSON.parse(built.files.get('031/streets/89402.json')!)['OAK ST']).toContainEqual([8, 8, '0312'])
  })
})

describe('build, with an attributed list from a file', () => {
  let rows: Array<Record<string, unknown>> | undefined
  let built: Built

  const county: County = {
    ...COUNTY,
    list: {
      file: 'list.csv',
      source: 'https://example.test/downloads',
      read: (row) => row.NUMBER ? { number: Number(row.NUMBER), street: text(row.STREET), zip: '89402', precinct: text(row.PRECINCT) } : undefined
    }
  }
  const run = () => {
    built = build(county, [outline('1', square(0, 1)), outline('2', square(1, 2)), outline('4', square(0.2, 0.3))], [
      point('5 Main St 89402', 0.5), point('7 Main St 89402', 0.5), point('9 Main St 89402', 1.5), point('11 Main St 89402', 1.5), point('3 Oak St 89402', 1.5), point('13 Main St 89402', 0.25)
    ], rows)
  }
  const streets = () => JSON.parse(built.files.get('031/streets/89402.json')!)

  beforeEach(() => {
    rows = [
      { NUMBER: '5', STREET: 'Main Street', PRECINCT: '1' },
      { NUMBER: '9', STREET: 'Main Street', PRECINCT: '1' },
      { NUMBER: '13', STREET: 'Main Street', PRECINCT: '3' },
      { STREET: 'Main Street', PRECINCT: '1' },
      { NUMBER: '15', STREET: 'Main Street', PRECINCT: '' }
    ]
  })

  context('before anyone has saved the file', () => {
    beforeEach(() => {
      rows = undefined
      run()
    })

    it('places every address on the map', () => {
      expect(streets()['MAIN ST'].slice(0, 2)).toEqual([[5, 7, '0311'], [9, 11, '0312']])
    })

    it('leaves the list out of the report and the sources', () => {
      expect([built.report.list, built.files.get('031/DISCLAIMER.txt')]).toEqual([undefined, disclaimer(county)])
    })
  })

  context('with the file', () => {
    beforeEach(run)

    it('answers from the list, wherever the map puts the address', () => {
      expect(streets()['MAIN ST']).toEqual([[5, 9, '0311'], [11, 11, '0312'], [13, 13, '0313']])
    })

    it('fills in the addresses the list leaves out from the address points', () => {
      expect(streets()['OAK ST']).toEqual([[3, 3, '0312']])
      expect(built.report.list).toEqual({ rows: 5, unreadable: 2, filled: 2 })
    })

    it('says where the list and the map differ', () => {
      expect([built.report.compared, built.report.differ, built.report.differStreets]).toEqual([4, 2, [['MAIN ST 89402', 2]]])
    })

    it('counts no overlap where the list has the answer', () => {
      expect(built.report.overlapping).toBe(0)
    })

    it('lists a precinct on the list with no outline', () => {
      expect(built.report.noOutline).toEqual(['3'])
    })

    it('names the list\'s web page in the disclaimer', () => {
      expect(built.files.get('031/DISCLAIMER.txt')).toContain('Attributed list: https://example.test/downloads\n')
    })
  })
})

describe('disclaimer', () => {
  it('sets out the notice and the sources under headings in capitals, as the lookup\'s disclaimer page reads them', () => {
    expect(disclaimer(COUNTY).split('\n\n')).toEqual([
      'DATA',
      'A demo county.',
      'Built with the street-ranges sample build, which takes the simple approach: it has not been checked for accuracy.',
      'SOURCES',
      'Precinct map: https://example.test/precincts',
      'Addresses: https://example.test/addresses\n'
    ])
  })
})
