import { text, withoutUnit, type County } from '../src/county.ts'

// Inyo County, California: Bishop, Lone Pine and Death Valley. The place to start, since two public layers have it all.
// Its address layer gives each address both a location and its precinct, so the build answers with the county's own
// precinct, then checks each one against the precinct map.
const inyo: County = {
  state: 'ca',
  stateName: 'California',
  stateFips: '06',
  fips: '027',
  name: 'Inyo County',
  lookupKey: 'ca-14',
  precincts: {
    url: 'https://gis.inyo.gov/server/rest/services/Election_Precincts/FeatureServer/1',
    fields: ['precinct'],
    number: (p) => text(p.precinct)
  },
  addresses: {
    url: 'https://gis.inyo.gov/server/rest/services/AttributedAddresses/FeatureServer/0',
    fields: ['FULL_ADDR', 'zipcode', 'elec_prec'],
    // "350 W MARKET ST" is house number 350 on W MARKET ST. A letter after the number (500A) is left out, and so is a unit after the street.
    read: (p) => {
      const line = text(p.FULL_ADDR).match(/^(\d+)\S* (.+)$/)
      return line ? { number: Number(line[1]), street: withoutUnit(line[2]), zip: text(p.zipcode) } : undefined
    },
    precinct: (p) => text(p.elec_prec) || undefined
  },
  notice: 'A demo county, built from Inyo County\'s public precinct map and address layer. To be sure of your precinct, ask the Inyo County Clerk-Recorder\'s office.'
}

export default inyo
