import type { Point, Quad, Wall, WallObject } from '@wallplay/contracts'

export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))
export const identityCorners = (): Quad => [
  { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 },
]

export function fitObject(o: WallObject, wall: Pick<Wall, 'width' | 'height'>): WallObject {
  const circle = o.kind === 'circle'
  const width = clamp(Math.round(o.width), 1, circle ? Math.min(wall.width, wall.height) : wall.width)
  const height = circle ? width : clamp(Math.round(o.height), 1, wall.height)
  return { ...o, width, height, x: clamp(Math.round(o.x), 0, wall.width - width),
    y: clamp(Math.round(o.y), 0, wall.height - height) }
}

// Positive-area overlap. A tangent edge alone does not occupy a cell.
export function intersectsRect(o: WallObject, r: Pick<WallObject, 'x' | 'y' | 'width' | 'height'>) {
  if (o.kind === 'rectangle') return o.x < r.x + r.width && o.x + o.width > r.x &&
    o.y < r.y + r.height && o.y + o.height > r.y
  const radius = o.width / 2
  const x = o.x + radius, y = o.y + radius
  return (x - clamp(x, r.x, r.x + r.width)) ** 2 +
    (y - clamp(y, r.y, r.y + r.height)) ** 2 < radius ** 2
}

// Row-major homography from the unit square to a convex output quad.
export function homography([a, b, c, d]: Quad) {
  const dx = a.x - b.x + c.x - d.x, dy = a.y - b.y + c.y - d.y
  const bx = b.x - c.x, by = b.y - c.y, dx2 = d.x - c.x, dy2 = d.y - c.y
  const det = bx * dy2 - dx2 * by
  if (Math.abs(det) < 1e-9) throw new Error('Degenerate projection')
  const g = (dx * dy2 - dx2 * dy) / det, h = (bx * dy - dx * by) / det
  return [b.x * (1 + g) - a.x, d.x * (1 + h) - a.x, a.x,
    b.y * (1 + g) - a.y, d.y * (1 + h) - a.y, a.y, g, h, 1]
}

export function mapPoint(m: number[], {x, y}: Point): Point {
  const w = m[6] * x + m[7] * y + m[8]
  return { x: (m[0] * x + m[1] * y + m[2]) / w, y: (m[3] * x + m[4] * y + m[5]) / w }
}
