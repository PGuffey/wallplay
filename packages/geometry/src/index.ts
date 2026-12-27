import { maxPolygonPoints, wallObject, type Point, type Polygon, type Quad,
  type Wall, type WallObject } from '@wallplay/contracts'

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

export function makePolygon(id: string, name: string, vertices: readonly Point[]): Polygon | undefined {
  if (vertices.length < 3 || vertices.length > maxPolygonPoints) return
  const xs = vertices.map(p => p.x), ys = vertices.map(p => p.y)
  const x = Math.min(...xs), y = Math.min(...ys)
  const width = Math.max(...xs) - x, height = Math.max(...ys) - y
  if (!width || !height) return
  const points = vertices.map(p => ({ x: (p.x - x) / width, y: (p.y - y) / height }))
  const result = wallObject.safeParse({ id, name, kind: 'polygon', x, y, width, height, points })
  if (result.success && result.data.kind === 'polygon') return result.data
}

export function polygonVertices(o: Polygon): Point[] {
  return o.points.map(p => ({ x: o.x + p.x * o.width, y: o.y + p.y * o.height }))
}

// Positive for clockwise winding on a canvas, where y increases downwards.
export function signedArea(vertices: readonly Point[]): number {
  let area = 0
  const a = vertices[0]
  for (let i = 2; i < vertices.length; i++) {
    const b = vertices[i-1], c = vertices[i]
    area += (b.x-a.x)*(c.y-a.y) - (b.y-a.y)*(c.x-a.x)
  }
  return area / 2
}

export function pointInPolygon(p: Point, vertices: readonly Point[]): boolean {
  if (vertices.length < 3) return false
  let inside = false
  for (let i = 0, j = vertices.length - 1; i < vertices.length; j = i++) {
    const a = vertices[j], b = vertices[i]
    const dx = b.x - a.x, dy = b.y - a.y
    const cross = dx * (p.y - a.y) - dy * (p.x - a.x)
    if (Math.abs(cross) <= Number.EPSILON * 16 * (dx*dx + dy*dy) &&
        p.x >= Math.min(a.x,b.x) && p.x <= Math.max(a.x,b.x) &&
        p.y >= Math.min(a.y,b.y) && p.y <= Math.max(a.y,b.y)) return true
    if ((a.y > p.y) !== (b.y > p.y) && (cross > 0) === (dy > 0)) inside = !inside
  }
  return inside
}

type Rect = Pick<WallObject, 'x' | 'y' | 'width' | 'height'>

function polygonOverlap(o: Polygon, r: Rect) {
  // Transform the cell once, avoiding a new vertex array per grid cell.
  const left = (r.x - o.x) / o.width, right = (r.x + r.width - o.x) / o.width
  const top = (r.y - o.y) / o.height, bottom = (r.y + r.height - o.y) / o.height
  const x = (left + right) / 2, y = (top + bottom) / 2
  const eps = Number.EPSILON * 16
  for (let i = 0, j = o.points.length - 1; i < o.points.length; j = i++) {
    const a = o.points[j], b = o.points[i]
    // Test each edge against the open rectangle on both axes and the edge normal.
    if (Math.max(a.x,b.x) <= left + eps || Math.min(a.x,b.x) >= right - eps ||
        Math.max(a.y,b.y) <= top + eps || Math.min(a.y,b.y) >= bottom - eps) continue
    const dx = b.x - a.x, dy = b.y - a.y
    const distance = Math.abs(dx * (y - a.y) - dy * (x - a.x))
    const radius = (Math.abs(dx) * (bottom - top) + Math.abs(dy) * (right - left)) / 2
    if (distance < radius - eps) return true
  }
  // With no edge in the cell interior, the whole interior is either inside or outside.
  return pointInPolygon({ x, y }, o.points)
}

// Positive-area overlap. A tangent edge alone does not occupy a cell.
export function intersectsRect(o: WallObject, r: Rect) {
  if (r.width <= 0 || r.height <= 0 || o.x >= r.x + r.width || o.x + o.width <= r.x ||
      o.y >= r.y + r.height || o.y + o.height <= r.y) return false
  if (o.kind === 'rectangle') return true
  if (o.kind === 'polygon') return polygonOverlap(o, r)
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
