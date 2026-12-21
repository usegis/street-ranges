import type { Built } from './build.ts'
import type { County } from './county.ts'
import { percent, warnings } from './report.ts'
import { TIGER_PAGE, TIGER_YEAR } from './tiger.ts'

const REPO = 'https://github.com/usegis/street-ranges'
// The lookup opens a precinct from its address: #nv-31-8110 is Washoe's 8110. California's links have no state.
const LOOKUP = 'https://usegis.org/lookup/'

// The page's file name: "Washoe County" is washoe.md, as usegis.org/data names California's county pages.
export const pageName = (county: County) => `${county.name.replace(/ County$/, '').toLowerCase().replace(/ /g, '-')}.md`

// The county's page for usegis.org/data, in Markdown: how its files were built, the build's report, and its precincts,
// each with its description from TIGER when there is one. It sits at docs/<state>/<county>.md there, beside the
// state's page (index.md), with Privacy at ../privacy.md.
export function countyPage (county: County, { report, precincts }: Built, descriptions = new Map<string, string>()): string {
  const title = `${county.name}, ${county.stateName}`
  const attributed = !!county.addresses.precinct
  const noun = attributed ? 'addresses' : 'address points'
  const found = warnings(report)
  return [
    `# ${title}`,
    '',
    `Street ranges are generated for ${title}, to match ${percent(report.placed, report.addresses)} of the county's ${noun} to a precinct using these sources:`,
    '',
    `- **Precinct map:** ${county.name}'s public [precinct map](${county.precincts.url}).`,
    attributed
      ? `- **Addresses:** the county's public [address list](${county.addresses.url}), each address listed with its precinct.`
      : `- **Addresses:** the county's public [address points](${county.addresses.url}), each placed in the precinct outline around it.`,
    ...(descriptions.size ? [`- **Precinct descriptions:** towns, roads and water from the Census Bureau's [TIGER ${TIGER_YEAR}](${TIGER_PAGE}) maps.`] : []),
    '',
    `This is a demo county, built by the [street-ranges](${REPO}) sample build and not checked for accuracy. To be sure of a precinct, ask the county's elections office.`,
    '',
    '## Build report',
    '',
    ...(found.length ? found.map((warning) => `- ${warning}`) : ['Nothing to look into: every address was read and placed in one precinct.']),
    '',
    '## Precincts',
    '',
    `${title}, has ${precincts.length.toLocaleString('en-US')} precincts with addresses, each linked to the lookup's map with the zipcodes it covers:`,
    '',
    ...precincts.map(([number, zips]) => {
      const description = descriptions.get(number)
      return `- [${number}](${LOOKUP}#${county.state}-${county.key}-${number.replace(/^0+(?=.)/, '')}): ${description ? `${description} (${zips.join(', ')})` : zips.join(', ')}`
    }),
    '',
    '---',
    '',
    `[${county.stateName}](index.md) · [Privacy](../privacy.md)`
  ].join('\n') + '\n'
}
