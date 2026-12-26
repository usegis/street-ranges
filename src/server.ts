import type { Fetcher, Pause } from './arcgis.ts'

// Says what's asking, so a county's server log can tell what this is and where to read about it.
const USER_AGENT = 'street-ranges/1.0 (precinct lookup files from public GIS layers; +https://github.com/usegis/street-ranges)'
export const fetcher: Fetcher = (url) => fetch(url, { signal: AbortSignal.timeout(120_000), headers: { 'User-Agent': USER_AGENT } })

export const pause: Pause = (seconds) => new Promise((resolve) => {
  console.log(`  no answer, asking again in ${seconds} seconds`)
  setTimeout(resolve, seconds * 1000)
})
