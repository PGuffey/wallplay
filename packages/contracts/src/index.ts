import { z } from 'zod'

export const id = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,63}$/)
const label = z.string().min(1).max(60).regex(/\S/)
const length = z.number().positive().max(8192)
const normalized = z.number().min(0).max(1)
const point = z.strictObject({ x: normalized, y: normalized })
export type Point = z.infer<typeof point>
export const maxPolygonPoints = 128

// Coordinates are relative to the object's tight bounding box, independent of wall size.
function side(a: Point, b: Point, p: Point) {
  const cross = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)
  return Math.abs(cross) < 1e-14 ? 0 : Math.sign(cross)
}

function simpleOutline(points: Point[]) {
  const n = points.length
  if (n < 3 || n > maxPolygonPoints) return false
  for (const axis of ['x', 'y'] as const) {
    if (!points.some(p => p[axis] === 0) || !points.some(p => p[axis] === 1)) return false
  }
  for (let i = 0; i < n; i++) {
    const a = points[i], b = points[(i + 1) % n], next = points[(i + 2) % n]
    // A zero-length edge or a reversal along the preceding edge is invalid.
    if (!side(a, b, next) && (b.x-a.x)*(next.x-b.x) + (b.y-a.y)*(next.y-b.y) <= 0) return false
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue // Adjacent across the closing vertex.
      const c = points[j], d = points[(j + 1) % n]
      if (Math.max(a.x, b.x) < Math.min(c.x, d.x) || Math.max(c.x, d.x) < Math.min(a.x, b.x) ||
          Math.max(a.y, b.y) < Math.min(c.y, d.y) || Math.max(c.y, d.y) < Math.min(a.y, b.y)) continue
      // Nonadjacent edges cannot cross, touch or overlap. This excludes repeated vertices.
      if (side(a,b,c)*side(a,b,d) <= 0 && side(c,d,a)*side(c,d,b) <= 0) return false
    }
  }
  return true
}

const bounds = {
  id, name: label, x: z.number().nonnegative(), y: z.number().nonnegative(),
  width: length, height: length,
}
export const wallObject = z.discriminatedUnion('kind', [
  z.strictObject({ ...bounds, kind: z.literal('rectangle') }),
  z.strictObject({ ...bounds, kind: z.literal('circle') })
    .refine(o => o.width === o.height, 'Circles need equal dimensions'),
  z.strictObject({ ...bounds, kind: z.literal('polygon'),
    points: z.array(point).min(3).max(maxPolygonPoints)
      .refine(simpleOutline, 'Use a simple polygon spanning the entire bounding box'),
  }),
])

export const wallLayout = z.strictObject({
  version: z.literal(1), id, name: label,
  width: length.min(100), height: length.min(100), objects: z.array(wallObject).max(256),
}).refine(w => new Set(w.objects.map(o => o.id)).size === w.objects.length, 'Duplicate object ID')
  .refine(w => w.objects.every(o => o.x + o.width <= w.width && o.y + o.height <= w.height),
    'Objects must fit inside the wall')

export const quad = z.tuple([point, point, point, point]).refine(q => q.every((p, i) => {
  const b = q[(i + 1) % 4], c = q[(i + 2) % 4]
  return (b.x - p.x) * (c.y - p.y) - (b.y - p.y) * (c.x - p.x) > 0.005
}), 'Use four clockwise corners with no folds')
export const projectionProfile = z.strictObject({
  version: z.literal(1), id, layoutId: id, displayId: z.string().min(1).max(80), corners: quad,
})
export const gameManifest = z.strictObject({
  apiVersion: z.literal(1), id, title: label, entry: z.literal('src/index.ts'),
  minPlayers: z.number().int().min(1).max(8), maxPlayers: z.number().int().min(1).max(8),
}).refine(m => m.minPlayers <= m.maxPlayers, 'Invalid player range')

export type Wall = z.infer<typeof wallLayout>
export type WallObject = z.infer<typeof wallObject>
export type Quad = z.infer<typeof quad>
export type Polygon = Extract<WallObject, { kind: 'polygon' }>
export type Profile = z.infer<typeof projectionProfile>
export type Manifest = z.infer<typeof gameManifest>
export const schemas = {
  'wall-layout': z.toJSONSchema(wallLayout),
  'projection-profile': z.toJSONSchema(projectionProfile),
  'game-manifest': z.toJSONSchema(gameManifest),
}
