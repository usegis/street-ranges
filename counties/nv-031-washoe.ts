import { text, type County } from '../src/county.ts'

// Washoe County, Nevada: Reno, Sparks and the north shore of Lake Tahoe (Incline Village, Crystal Bay).
// Its address points don't carry a precinct, so each one is placed in the precinct outline around it.
const washoe: County = {
  state: 'nv',
  stateName: 'Nevada',
  stateFips: '32',
  fips: '031',
  name: 'Washoe County',
  precincts: {
    url: 'https://wcgisweb.washoecounty.us/arcgis/rest/services/OpenData/OpenData/FeatureServer/7',
    fields: ['PRECINCT'],
    number: (p) => text(p.PRECINCT)
  },
  addresses: {
    url: 'https://services.arcgis.com/iCGWaR7ZHc5saRIl/arcgis/rest/services/Nightly_OpenData_Update/FeatureServer/3',
    fields: ['ADDNUM', 'STDIRPRE', 'STREET', 'STTYPE', 'STDIRSUF', 'ZIP'],
    // The street comes in parts: "N", "VIRGINIA", "ST". ADDNUMSUF is a letter after the number (500A), left out.
    read: (p) => ({
      number: Number(p.ADDNUM),
      street: [p.STDIRPRE, p.STREET, p.STTYPE, p.STDIRSUF].map(text).filter(Boolean).join(' '),
      zip: text(p.ZIP).slice(0, 5)
    })
  },
  notice: 'A demo county, built from Washoe County\'s public precinct map and address points. To be sure of your precinct, ask the Washoe County Registrar of Voters.'
}

export default washoe
