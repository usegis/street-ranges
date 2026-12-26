import { text, type County, type Properties, type RoadSide } from '../src/county.ts'

// Delaware County, Pennsylvania, next to Philadelphia. It publishes no address points, so its addresses come from its road
// centerlines, which list the house numbers on each side of every block.
//
// It also shows two towns sharing a street name in one zipcode. There's a 220 Highland Ave, Media 19063 in Middletown
// Township and another in Upper Providence Township, three miles apart, and the lookup names both precincts.
const road = (p: Properties, side: 'L' | 'R'): RoadSide => ({
  from: Number(p[`FromAddr_${side}`]),
  to: Number(p[`ToAddr_${side}`]),
  // E, O, B for both or Z for none.
  side: ({ E: 'even', O: 'odd' } as const)[text(p[`Parity_${side}`])],
  street: [p.St_PreDir, p.St_PreTyp, p.St_Name, p.St_PosTyp, p.St_PosDir].map(text).filter(Boolean).join(' '),
  zip: text(p[`PostCode_${side}`]).slice(0, 5)
})

const delaware: County = {
  state: 'pa',
  stateName: 'Pennsylvania',
  stateFips: '42',
  fips: '045',
  name: 'Delaware County',
  precincts: {
    url: 'https://mapservices.pasda.psu.edu/server/rest/services/pasda/DelawareCounty/MapServer/9',
    order: 'OBJECTID_1',
    fields: ['precinctid'],
    // A few have a space inside: "04000SW -1".
    number: (p) => text(p.precinctid).replace(/\s/g, '')
  },
  addresses: {
    url: 'https://mapservices.pasda.psu.edu/server/rest/services/pasda/DelawareCounty/MapServer/0',
    order: 'OBJECTID_1',
    fields: ['FromAddr_L', 'ToAddr_L', 'Parity_L', 'PostCode_L', 'FromAddr_R', 'ToAddr_R', 'Parity_R', 'PostCode_R', 'St_PreDir', 'St_PreTyp', 'St_Name', 'St_PosTyp', 'St_PosDir'],
    sides: (p) => ({ left: road(p, 'L'), right: road(p, 'R') })
  },
  notice: 'A demo county, built from Delaware County\'s public voting areas and road centerlines. To be sure of your precinct, ask the Delaware County Bureau of Elections.'
}

export default delaware
