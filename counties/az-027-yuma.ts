import { text, type County } from '../src/county.ts'

// The towns Yuma writes between the street and the zipcode, as in "573 E 12TH ST SOMERTON 85350".
const TOWN = / (SAN LUIS|YUMA|SOMERTON|WELLTON|TACNA|DATELAND|GADSDEN|ROLL|MOHAWK|HYDER)$/

// Yuma County, Arizona. Its election address layer lists each address with its precinct (an "attributed" layer),
// so no point has to be placed on the map. Each address is one line of text, split apart here.
const yuma: County = {
  state: 'az',
  stateName: 'Arizona',
  stateFips: '04',
  fips: '027',
  name: 'Yuma County',
  precincts: {
    url: 'https://arcgis.yumacountyaz.gov/webgis/rest/services/Elections/MapServer/9',
    order: 'OBJECTID_1',
    fields: ['CODE'],
    number: (p) => text(p.CODE)
  },
  addresses: {
    url: 'https://arcgis.yumacountyaz.gov/webgis/rest/services/Voter_Addresses/MapServer/0',
    fields: ['OriginalAd', 'Precinct'],
    read: (p) => {
      const line = text(p.OriginalAd).match(/^(\d+) (.+) (\d{5})$/)
      return line ? { number: Number(line[1]), street: line[2].replace(TOWN, ''), zip: line[3] } : undefined
    },
    // "PRECINCT 037" is precinct 037, matching the outline's CODE.
    precinct: (p) => text(p.Precinct).replace(/^PRECINCT /, '') || undefined
  },
  notice: 'A demo county, built from Yuma County\'s public precinct map and election address list. To be sure of your precinct, ask the Yuma County Recorder.'
}

export default yuma
