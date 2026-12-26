import { beforeEach, describe, expect, it } from 'vitest'
import type { Built, Report } from '../src/build.ts'
import { text, type County } from '../src/county.ts'
import { countyPage, pageName } from '../src/page.ts'

const none = { from: 0, to: 0, street: '', zip: '' }
const COUNTY: County = {
  state: 'nv',
  stateName: 'Nevada',
  stateFips: '32',
  fips: '031',
  name: 'Washoe County',
  precincts: { url: 'https://example.test/precincts', fields: ['PREC'], number: (p) => text(p.PREC) },
  addresses: { url: 'https://example.test/addresses', fields: [], read: () => undefined },
  notice: 'A demo county.'
}

describe('pageName', () => {
  it('names the page for the county, lowercase with hyphens', () => {
    expect(pageName({ ...COUNTY, name: 'Santa Cruz County' })).toBe('santa-cruz.md')
  })
})

describe('countyPage', () => {
  let county: County
  let report: Report
  let descriptions: Map<string, string>
  const page = () => countyPage(county, { files: new Map(), entry: { name: county.name, zipcodes: [] }, report, shapes: new Map(), precincts: ['8110', '8111'] } satisfies Built, descriptions)

  beforeEach(() => {
    county = COUNTY
    descriptions = new Map()
    report = { addresses: 2000, placed: 2000, unreadable: 0, outside: 0, overlapping: 0, split: 0, compared: 0, differ: 0, differStreets: [], noOutline: [], unused: [], repeated: [], unusual: [], fewHomes: [] }
  })

  context('for a county whose address points are placed in outlines', () => {
    it('says how many were placed, and from which layers', () => {
      expect(page()).toContain('# Washoe County, Nevada\n\nStreet ranges are generated for Washoe County, Nevada, to match 100.0% of the county\'s address points to a precinct using these sources:\n\n' +
        '- **Precinct map:** Washoe County\'s public [precinct map](https://example.test/precincts).\n' +
        '- **Addresses:** the county\'s public [address points](https://example.test/addresses), each placed in the precinct outline around it.\n')
    })

    it('says it is a demo, not checked for accuracy', () => {
      expect(page()).toContain('This is a demo county, built by the [street-ranges](https://github.com/usegis/street-ranges) sample build and not checked for accuracy.')
    })

    it('lists each precinct, linked to its place in the lookup', () => {
      expect(page()).toContain('Washoe County, Nevada, has 2 precincts with addresses, each linked to the lookup\'s map:\n\n' +
        '- [8110](https://usegis.org/lookup/#nv-031-8110)\n- [8111](https://usegis.org/lookup/#nv-031-8111)\n')
    })

    it('ends with links to the state\'s page and Privacy', () => {
      expect(page()).toMatch(/\n---\n\n\[Nevada\]\(index\.md\) · \[Privacy\]\(\.\.\/privacy\.md\)\n$/)
    })
  })

  context('for a county that lists each address with its precinct', () => {
    beforeEach(() => {
      county = { ...COUNTY, addresses: { ...COUNTY.addresses, precinct: () => '8110' } }
    })

    it('says so, and counts addresses rather than points', () => {
      expect(page()).toContain('of the county\'s addresses to a precinct')
      expect(page()).toContain('the county\'s public [address list](https://example.test/addresses), each address listed with its precinct.')
    })
  })

  context('for a county with road centerlines', () => {
    beforeEach(() => {
      county = { ...county, addresses: { url: 'https://example.test/roads', fields: [], sides: () => ({ left: none, right: none }) } }
    })

    it('says the house numbers came from the roads', () => {
      expect(page()).toContain('100.0% of the county\'s house numbers to a precinct')
      expect(page()).toContain('- **Addresses:** the house numbers along each block of the county\'s public [road centerlines](https://example.test/roads), each placed beside its road, then in the precinct outline around it.\n')
    })
  })

  context('with an attributed list from a file', () => {
    beforeEach(() => {
      county = { ...COUNTY, list: { file: 'list.csv', source: 'https://example.test/downloads', read: () => undefined } }
      report = { ...report, list: { rows: 1800, unreadable: 0, filled: 250 } }
    })

    it('puts the list before the address points that fill it in', () => {
      expect(page()).toContain('- **Attributed list:** each address with its precinct, from the county\'s public [list](https://example.test/downloads). It answers first.\n' +
        '- **Addresses:** the county\'s public [address points](https://example.test/addresses), filling in what the list leaves out, each placed in the precinct outline around it.\n')
    })
  })

  context('when the map could be compared', () => {
    beforeEach(() => {
      report = { ...report, compared: 1990, differ: 3 }
    })

    it('says how often the two agree, first in the build report', () => {
      expect(page()).toContain('## Build report\n\nThe county\'s list and its map agree on 1,987 of 1,990 addresses (99.8%). The list is the answer for the other 3.\n\n')
    })
  })

  context('with descriptions from TIGER', () => {
    beforeEach(() => {
      descriptions = new Map([['8110', 'Reno, near Plumas St and Mt Rose St']])
    })

    it('names TIGER among the sources', () => {
      expect(page()).toContain('- **Precinct descriptions:** towns, roads and water from the Census Bureau\'s [TIGER 2026](https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.html) maps.\n')
    })

    it('describes each precinct that has one', () => {
      expect(page()).toContain('- [8110](https://usegis.org/lookup/#nv-031-8110): Reno, near Plumas St and Mt Rose St\n- [8111](https://usegis.org/lookup/#nv-031-8111)\n')
    })
  })

  context('without descriptions', () => {
    it('leaves TIGER out of the sources', () => {
      expect(page()).not.toContain('TIGER')
    })
  })

  context('for a county the lookup numbers its own way', () => {
    beforeEach(() => {
      county = { ...COUNTY, lookupKey: 'ca-14' }
    })

    it('links each precinct by that number', () => {
      expect(page()).toContain('- [8110](https://usegis.org/lookup/#ca-14-8110)\n')
    })
  })

  context('for a precinct numbered with zeros in front', () => {
    it('links it without them, as the lookup names it', () => {
      const yuma = countyPage({ ...county, state: 'az', fips: '027' }, { files: new Map(), entry: { name: '', zipcodes: [] }, report, shapes: new Map(), precincts: ['037'] })
      expect(yuma).toContain('- [037](https://usegis.org/lookup/#az-027-37)')
    })
  })

  context('when the build found nothing to look into', () => {
    it('says so under the build report', () => {
      expect(page()).toContain('## Build report\n\nNothing to look into: every address was read and placed in one precinct.\n')
    })
  })

  context('when the build has warnings', () => {
    beforeEach(() => {
      report = { ...report, placed: 1994, outside: 6 }
    })

    it('lists each one under the build report', () => {
      expect(page()).toContain('## Build report\n\n- 6 addresses are outside every precinct outline. They may be just past the county line, or the outlines may have gaps.\n')
    })
  })
})
