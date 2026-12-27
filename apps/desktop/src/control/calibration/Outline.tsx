import { Circle, Group, Line, Rect } from 'react-konva'
import type { Point } from '@wallplay/contracts'

export const distance = (a: Point, b: Point) => Math.hypot(a.x-b.x, a.y-b.y)
export function nearestHandle(p: Point, vertices: Point[], scale: number) {
  let index = -1, limit = 10
  vertices.forEach((v, i) => {
    const d = distance(p, v) * scale
    if (d < limit) { limit = d; index = i }
  })
  return index
}

// Find the edge closest to the click, even inside a narrow concave notch.
export function insertOnEdge(p: Point, vertices: Point[], scale: number) {
  let index = -1, limit = 7
  let closest = p
  vertices.forEach((a, i) => {
    const b = vertices[(i+1) % vertices.length]
    const dx = b.x-a.x, dy = b.y-a.y
    const t = ((p.x-a.x)*dx + (p.y-a.y)*dy) / (dx*dx + dy*dy)
    if (t <= 0 || t >= 1) return
    const q = { x: a.x+t*dx, y: a.y+t*dy }
    const d = distance(q, p) * scale
    if (d < limit) { limit = d; index = i; closest = q }
  })
  if (index >= 0) return vertices.toSpliced(index+1, 0, closest)
}

export function Outline({ points, aim, scale }: { points: Point[]; aim?: Point; scale: number }) {
  const line = points.flatMap(p => [p.x*scale, p.y*scale])
  const next = aim && [aim.x*scale, aim.y*scale]
  return <Group>
    {points.length >= 3 && <Line points={line} closed fill="#ffffff10" />}
    {points.length > 1 && <Line points={line} stroke="white" strokeWidth={2} />}
    {next && points.length > 0 && <Line points={[...line.slice(-2), ...next]}
      stroke="white" strokeWidth={1.5} dash={[6, 4]} />}
    {next && points.length > 1 && <Line points={[...next, ...line.slice(0,2)]}
      stroke="#aaa" strokeWidth={1} dash={[3, 4]} />}
    {points.length >= 3 && <Circle x={line[0]} y={line[1]} radius={10} stroke="white" strokeWidth={1.5} />}
    {points.map((p, i) => <Rect key={i} x={p.x*scale-4} y={p.y*scale-4}
      width={8} height={8} fill="white" stroke="#080808" strokeWidth={1} />)}
  </Group>
}
