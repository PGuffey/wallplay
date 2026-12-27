import type { GameContext } from '@wallplay/game-sdk'
import type { Point, WallObject } from '@wallplay/contracts'
import { clamp, pointInPolygon, polygonVertices, signedArea } from '@wallplay/geometry'

type Layout = GameContext['wall']
type Surface = Pick<WallObject, 'x' | 'y' | 'width' | 'height' | 'kind'> & { vertices?: Point[] }

// Expand normalized outlines once per wall snapshot, outside the physics loop.
function surfaces(wall: Layout): Surface[] {
  return wall.objects.map(o => o.kind === 'polygon' ? { ...o, vertices: polygonVertices(o) } : o)
}

// Clamp the projection to each edge segment. The nearest point yields a flat
// edge normal or a radial corner normal, also inside the recess of a concave wall.
function polygonContact(p: Point, r: number, vertices: Point[]) {
  let dx = 0, dy = 0, best = Infinity
  let a = vertices[vertices.length - 1]
  for (const b of vertices) {
    const ex = b.x - a.x, ey = b.y - a.y
    const length2 = ex * ex + ey * ey
    const t = clamp(((p.x - a.x) * ex + (p.y - a.y) * ey) / length2, 0, 1)
    const x = p.x - (a.x + t * ex), y = p.y - (a.y + t * ey)
    const d2 = x * x + y * y
    if (d2 === 0) {
      const sign = Math.sign(signedArea(vertices)) / Math.sqrt(length2)
      return { nx: ey * sign, ny: -ex * sign, depth: r }
    }
    if (d2 < best) { dx = x; dy = y; best = d2 }
    a = b
  }
  const d = Math.sqrt(best)
  const distance = pointInPolygon(p, vertices) ? -d : d
  if (distance >= r - 1e-8) return
  return { nx: dx / distance, ny: dy / distance, depth: r - distance }
}

// The closest point on a box gives radial normals on its corners as well as
// flat normals along its edges. Circle coordinates also describe a bounding box.
function contact(p: Point, r: number, o: Surface) {
  const { x, y } = p
  if (x + r <= o.x || y + r <= o.y || x - r >= o.x + o.width || y - r >= o.y + o.height) return
  if (o.vertices) return polygonContact(p, r, o.vertices)
  const radius = o.kind === 'circle' ? o.width / 2 : 0
  const dx = x - (radius ? o.x + radius : clamp(x, o.x, o.x + o.width))
  const dy = y - (radius ? o.y + radius : clamp(y, o.y, o.y + o.height))
  const d2 = dx * dx + dy * dy
  if (d2 >= (r + radius) ** 2) return
  const d = Math.sqrt(d2)
  return { nx: d ? dx / d : 0, ny: d ? dy / d : -1, depth: r + radius - d }
}

export function createArena(initial: Layout) {
  let wall = initial, solids = surfaces(wall)
  const { width, height } = initial
  const scale = Math.min(width, height)
  const r = scale / 60, speed = scale * .64
  const ball = { x: 0, y: 0, vx: 0, vy: 0, r }
  const paddle: Surface = { kind: 'rectangle', x: width / 2 - 7 * r, y: height - 5 * r,
    width: 14 * r, height: 1.2 * r }
  const trail: Point[] = []
  const sparks: (Point & { age: number })[] = []
  let ticks = 0, remainder = 0, blocked = false

  function overlaps(point: Point) {
    return !!contact(point, r, paddle) || solids.some(o => contact(point, r, o))
  }

  // Live edits can cover the ball entirely. Seek a nearby open spot once,
  // including when a previously unplayable layout becomes playable again.
  function relocate() {
    blocked = false
    if (!overlaps(ball)) return
    trail.length = 0
    let distance = Infinity
    let best: Point | undefined
    for (let row = 1; row < 20; row++) {
      for (let col = 1; col < 20; col++) {
        const p = { x: width * col / 20, y: height * row / 20 }
        const d = (p.x - ball.x) ** 2 + (p.y - ball.y) ** 2
        if (d < distance && !overlaps(p)) { best = p; distance = d }
      }
    }
    if (best) Object.assign(ball, best)
    else blocked = true
  }

  function serve() {
    ball.x = paddle.x + paddle.width / 2
    ball.y = paddle.y - 2 * r
    ball.vx = -.6 * speed
    ball.vy = -.8 * speed
    trail.length = sparks.length = 0
    ticks = remainder = 0
    relocate()
  }
  serve()

  function bounce(nx: number, ny: number, depth: number, bat = false) {
    ball.x += nx * depth
    ball.y += ny * depth
    const toward = ball.vx * nx + ball.vy * ny
    if (toward >= 0) return
    if (bat && ny === -1) {
      // Aim by striking off-center.
      const offset = (ball.x - paddle.x) / paddle.width - .5
      const angle = offset * 2.1
      ball.vx = speed * Math.sin(angle)
      ball.vy = -speed * Math.cos(angle)
    } else {
      ball.vx -= 2 * toward * nx
      ball.vy -= 2 * toward * ny
    }
    sparks.push({ x: ball.x - nx * r, y: ball.y - ny * r, age: 0 })
  }

  // At 120 Hz the ball travels less than a third of its radius per tick.
  // Slow motion and coarse host frames follow the same path through thin walls.
  const hz = 120
  function advance(seconds: number, direction: number) {
    remainder += seconds * hz
    while (remainder >= 1) {
      remainder--
      paddle.x = clamp(paddle.x + direction * scale / hz, 0, width - paddle.width)
      for (const s of sparks) s.age++
      while (sparks.length && sparks[0].age >= 32) sparks.shift()
      if (blocked) continue
      if (ticks++ % 4 === 0) {
        trail.unshift({ x: ball.x, y: ball.y })
        if (trail.length > 9) trail.pop()
      }
      ball.x += ball.vx / hz
      ball.y += ball.vy / hz
      for (const o of solids) {
        // Inside a notch, both sides of the same polygon may touch at once.
        for (let pass = 0; pass < (o.vertices ? 3 : 1); pass++) {
          const hit = contact(ball, r, o)
          if (!hit) break
          bounce(hit.nx, hit.ny, hit.depth)
        }
      }
      const hit = contact(ball, r, paddle)
      if (hit) bounce(hit.nx, hit.ny, hit.depth, true)
      if (ball.x < r) bounce(1, 0, r - ball.x)
      if (ball.y < r) bounce(0, 1, r - ball.y)
      if (ball.x > width - r) bounce(-1, 0, ball.x + r - width)
      if (ball.y > height - r) bounce(0, -1, ball.y + r - height)
    }
  }

  return {
    ball, paddle, trail, sparks, serve, advance,
    get wall() { return wall },
    get blocked() { return blocked },
    setWall(next: Layout) {
      wall = next
      solids = surfaces(wall)
      relocate()
    },
  }
}
