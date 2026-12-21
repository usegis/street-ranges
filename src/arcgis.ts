import type { Feature, FeatureCollection, Geometry } from 'geojson'
import type { Layer, Properties } from './county.ts'

export type Fetcher = (url: string) => Promise<Response>

// Every feature of a public ArcGIS layer, as GeoJSON in longitude and latitude.
//
// A layer answers at most maxRecordCount features per query (often 1,000 or 2,000), so this asks for one page at a
// time, ordered by one field so pages don't overlap, until a page comes back empty. Layers that can't page (an old
// MapServer with supportsPagination false) need another way in, such as the county's download.
export async function readLayer (layer: Layer, geometry: boolean, fetcher: Fetcher): Promise<Array<Feature<Geometry | null, Properties>>> {
  const features: Array<Feature<Geometry | null, Properties>> = []
  for (;;) {
    const query = new URLSearchParams({
      where: '1=1',
      outFields: '*',
      returnGeometry: String(geometry),
      outSR: '4326',
      orderByFields: layer.order ?? 'OBJECTID',
      resultOffset: String(features.length),
      f: 'geojson'
    })
    const reply = await fetcher(`${layer.url}/query?${query}`)
    if (!reply.ok) throw new Error(`${reply.status} from ${layer.url}`)
    const page = await reply.json() as FeatureCollection<Geometry | null, Properties> & { error?: { message: string } }
    // ArcGIS reports a bad query as a normal reply with an error inside, not as an HTTP error.
    if (page.error) throw new Error(`${layer.url}: ${page.error.message}`)
    if (page.features.length === 0) return features
    features.push(...page.features)
  }
}
