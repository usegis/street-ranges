import type { Feature, FeatureCollection, Geometry } from 'geojson'
import type { Layer, Properties } from './county.ts'

export type Fetcher = (url: string) => Promise<Response>
type Page = FeatureCollection<Geometry | null, Properties>

// Seconds to wait before asking again for a page that failed. A county's server can be busy for a minute or so.
export const PAUSES = [2, 10, 30]
export type Pause = (seconds: number) => Promise<void>

// A question the server understood and won't answer, such as a field it doesn't have. Asking again wouldn't help.
class Refused extends Error {}

async function askOnce<T> (url: string, fetcher: Fetcher): Promise<T> {
  const layer = url.split(/(?:\/query)?\?/)[0]
  const reply = await fetcher(url)
  if (!reply.ok) throw new (isBusy(reply.status) ? Error : Refused)(`${reply.status} from ${layer}`)
  const answer = await reply.json() as T & { error?: { code: number, message: string } }
  // ArcGIS reports a bad query as a normal reply with an error inside, not as an HTTP error.
  if (answer.error) throw new (isBusy(answer.error.code) ? Error : Refused)(`${layer}: ${answer.error.message}`)
  return answer
}

const isBusy = (status: number) => status >= 500 || status === 429 || status === 408

// One answer from a county's server, asking again after a pause when it's busy or the connection drops.
export async function ask<T> (url: string, fetcher: Fetcher, pause: Pause, pauses = PAUSES): Promise<T> {
  for (const seconds of pauses) {
    try {
      return await askOnce<T>(url, fetcher)
    } catch (error) {
      if (error instanceof Refused) throw error
      await pause(seconds)
    }
  }
  return await askOnce<T>(url, fetcher)
}

// Every feature of a public ArcGIS layer, as GeoJSON in longitude and latitude, with only the fields the county names.
//
// A layer answers at most maxRecordCount features per query (often 1,000 or 2,000), so this asks for one page at a
// time, ordered by one field so pages don't overlap, until a page comes back empty. Layers that can't page (an old
// MapServer with supportsPagination false) need another way in, such as the county's download.
export async function readLayer (layer: Layer, geometry: boolean, fetcher: Fetcher, pause: Pause): Promise<Array<Feature<Geometry | null, Properties>>> {
  const features: Array<Feature<Geometry | null, Properties>> = []
  for (;;) {
    const query = new URLSearchParams({
      where: '1=1',
      outFields: layer.fields.join(','),
      returnGeometry: String(geometry),
      outSR: '4326',
      orderByFields: layer.order ?? 'OBJECTID',
      resultOffset: String(features.length),
      f: 'geojson'
    })
    const page = await ask<Page>(`${layer.url}/query?${query}`, fetcher, pause)
    if (page.features.length === 0) return features
    features.push(...page.features)
  }
}
