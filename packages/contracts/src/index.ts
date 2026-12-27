import { z } from 'zod'

export const id = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,63}$/)
const label = z.string().min(1).max(60).regex(/\S/)
const length = z.number().positive().max(8192)
export const wallObject = z.strictObject({
  id, name: label, kind: z.enum(['rectangle', 'circle']),
  x: z.number().nonnegative(), y: z.number().nonnegative(),
  width: length, height: length,
}).refine(o => o.kind !== 'circle' || o.width === o.height, 'Circles need equal dimensions')

export const wallLayout = z.strictObject({
  version: z.literal(1), id, name: label,
  width: length.min(100), height: length.min(100), objects: z.array(wallObject).max(256),
}).refine(w => new Set(w.objects.map(o => o.id)).size === w.objects.length, 'Duplicate object ID')
  .refine(w => w.objects.every(o => o.x + o.width <= w.width && o.y + o.height <= w.height),
    'Objects must fit inside the wall')

const normalized = z.number().min(0).max(1)
const point = z.strictObject({ x: normalized, y: normalized })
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
export type Point = Quad[number]
export type Profile = z.infer<typeof projectionProfile>
export type Manifest = z.infer<typeof gameManifest>
export const schemas = {
  'wall-layout': z.toJSONSchema(wallLayout),
  'projection-profile': z.toJSONSchema(projectionProfile),
  'game-manifest': z.toJSONSchema(gameManifest),
}
