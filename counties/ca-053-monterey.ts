import { text, type County } from '../src/county.ts'
import { streetExtract } from '../src/list.ts'

// Monterey County, California: Salinas, Monterey and Big Sur. It shows an attributed list added as a second step.
// The precinct map and address points are public layers, enough for a first build. The county's elections office also
// posts a list of addresses with their precincts, which a person downloads. With that file in sources/, the next build
// answers from the list, and the address points fill in what it leaves out.
const monterey: County = {
  state: 'ca',
  stateName: 'California',
  stateFips: '06',
  fips: '053',
  name: 'Monterey County',
  lookupKey: 'ca-27',
  precincts: {
    url: 'https://maps.co.monterey.ca.us/server/rest/services/Hosted/Precinct_2025_08_13/FeatureServer/0',
    order: 'fid',
    fields: ['precinct'],
    number: (p) => text(p.precinct)
  },
  addresses: {
    url: 'https://maps.co.monterey.ca.us/server/rest/services/Locations/Addresses/FeatureServer/0',
    fields: ['NUMBER_', 'PREFIX', 'STREET', 'SUFFIX', 'ZIP'],
    read: (p) => ({
      number: Number(text(p.NUMBER_).match(/^\d+/)?.[0]),
      street: [p.PREFIX, p.STREET, p.SUFFIX].map(text).filter(Boolean).join(' '),
      zip: text(p.ZIP).slice(0, 5)
    })
  },
  list: {
    file: 'SGMJ001_Street_File.txt',
    source: 'https://www.countyofmonterey.gov/government/departments-a-h/elections/candidates/voter-data-and-gis-shape-files/',
    download: 'https://www.countyofmonterey.gov/home/showpublisheddocument/131909/639232710495200000',
    read: streetExtract
  },
  notice: 'A demo county, built from Monterey County\'s public precinct map, address points and street file. To be sure of your precinct, ask Monterey County Elections.'
}

export default monterey
