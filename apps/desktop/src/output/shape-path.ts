import type { WallObject } from '@wallplay/contracts'
import { polygonVertices, signedArea } from '@wallplay/geometry'

// Every subpath winds clockwise so a nonzero clip fills overlapping solids
// even when a polygon was traced in the opposite direction.
export function appendShape(ctx: CanvasRenderingContext2D, o: WallObject): void {
  const { x, y, width, height } = o
  if (o.kind === 'circle') {
    const r = width / 2
    ctx.moveTo(x + width, y + r)
    ctx.arc(x + r, y + r, r, 0, 2 * Math.PI)
  } else if (o.kind === 'polygon') {
    const vertices = polygonVertices(o)
    if (signedArea(vertices) < 0) vertices.reverse()
    ctx.moveTo(vertices[0].x, vertices[0].y)
    for (let i = 1; i < vertices.length; i++) ctx.lineTo(vertices[i].x, vertices[i].y)
    ctx.closePath()
  } else ctx.rect(x, y, width, height)
}
