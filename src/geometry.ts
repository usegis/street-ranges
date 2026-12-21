import type { Geometry, MultiPolygon, Polygon, Position } from 'geojson'

// Each polygon as its rings: the outline first, then any holes.
function polygons (geometry: Polygon | MultiPolygon): Position[][][] {
  return geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
}

// Whether a point is inside one ring, by counting how many of the ring's edges a line running east from the point
// crosses: an odd count is inside. A point exactly on an edge can go either way, which is fine for addresses.
export function inRing ([x, y]: Position, ring: Position[]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

// Inside a polygon means inside its outline and outside all of its holes (a lake, or a town that votes elsewhere).
export function inShape (point: Position, geometry: Polygon | MultiPolygon): boolean {
  return polygons(geometry).some(([outline, ...holes]) => inRing(point, outline) && !holes.some((hole) => inRing(point, hole)))
}

export function isArea (geometry: Geometry | null): geometry is Polygon | MultiPolygon {
  return geometry?.type === 'Polygon' || geometry?.type === 'MultiPolygon'
}

interface Outline { number: string, geometry: Polygon | MultiPolygon, box: [number, number, number, number] }

// The precinct outlines, ready to say which ones a point falls in. Each outline keeps its bounding box, so most
// outlines are ruled out with four comparisons before the slower test above.
export class PrecinctMap {
  private readonly outlines: Outline[]

  constructor (shapes: Map<string, Polygon | MultiPolygon>) {
    this.outlines = [...shapes].map(([number, geometry]) => {
      const points = polygons(geometry).flatMap(([outline]) => outline)
      const xs = points.map(([x]) => x)
      const ys = points.map(([, y]) => y)
      return { number, geometry, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }
    })
  }

  // Usually one precinct. None means the point is outside every outline; two means outlines overlap there.
  precinctsAt (point: Position): string[] {
    const [x, y] = point
    return this.outlines
      .filter(({ box: [west, south, east, north] }) => x >= west && x <= east && y >= south && y <= north)
      .filter(({ geometry }) => inShape(point, geometry))
      .map(({ number }) => number)
  }
}

// Coordinates rounded to 5 decimals (about a meter), dropping a point that rounds onto the one before it. That keeps
// the files small without changing what the map shows.
export function rounded (geometry: Polygon | MultiPolygon): Polygon | MultiPolygon {
  const ring = (points: Position[]) => points
    .map(([x, y]) => [Math.round(x * 1e5) / 1e5, Math.round(y * 1e5) / 1e5])
    .filter(([x, y], i, all) => i === 0 || x !== all[i - 1][0] || y !== all[i - 1][1])
  return geometry.type === 'Polygon'
    ? { type: 'Polygon', coordinates: geometry.coordinates.map(ring) }
    : { type: 'MultiPolygon', coordinates: geometry.coordinates.map((polygon) => polygon.map(ring)) }
}
