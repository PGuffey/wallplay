import { expect, test, vi } from 'vitest'
import { type Point, wallLayout } from '@wallplay/contracts'
import { makePolygon, pointInPolygon } from '@wallplay/geometry'
import { appendShape } from '../../apps/desktop/src/output/shape-path'
import { createArena } from '../../apps/desktop/src/sandbox/physics'
import { createGame } from '../../apps/desktop/src/sandbox/demo'
import emptyWall from '../fixtures/empty-wall.json'

const empty = wallLayout.parse(emptyWall)
const shelf = wallLayout.parse({ ...empty, objects: [
  { id: 'shelf', name: 'Shelf', kind: 'rectangle', x: 300, y: 500, width: 200, height: 1 },
] })

test('Ricochet reflects off a live one-pixel shelf even at the longest host frame', () => {
  const game = createArena(empty)
  const initial = { ...game.ball }
  game.setWall(shelf)
  expect(game.ball).toEqual(initial)
  game.advance(.1, 0)
  expect(game.ball.x).toBeCloseTo(initial.x + initial.vx * .1)
  expect(game.ball.vy).toBeCloseTo(-initial.vy)
  expect(game.ball.y).toBeGreaterThan(501 + game.ball.r)
  expect(game.sparks).toMatchObject([{ y: 501 }])
  const slow = createArena(shelf)
  for (let frame = 0; frame < 24; frame++) slow.advance(1 / 240, 0)
  expect(slow.ball).toEqual(game.ball)
  slow.setWall(empty)
  slow.serve()
  slow.advance(.1, 0)
  expect(slow.ball.y).toBeLessThan(500)
})

test('round objects reflect along their actual normal and conserve speed', () => {
  const game = createArena(wallLayout.parse({ ...empty, objects: [
    { id: 'clock', name: 'Clock', kind: 'circle', x: 300, y: 350, width: 100, height: 100 },
  ] }))
  const ball = Object.assign(game.ball, { x: 425, y: 432, vx: -384, vy: 0 })
  game.advance(.1, 0)
  expect(ball.vx).toBeGreaterThan(0)
  expect(ball.vy).toBeGreaterThan(300)
  expect(Math.hypot(ball.vx, ball.vy)).toBeCloseTo(384)
  expect(Math.hypot(ball.x - 350, ball.y - 400)).toBeGreaterThan(50 + ball.r)
})

test('a covered ball recovers on a new layout without mutating mapped objects', () => {
  const game = createArena(empty)
  const full = { ...shelf.objects[0], x: 0, y: 0, width: empty.width, height: empty.height }
  game.setWall({ ...shelf, objects: [Object.freeze(full)] })
  expect(game.blocked).toBe(true)
  game.setWall({ ...shelf, objects: [{ ...full, width: empty.width * .7 }] })
  expect(game.blocked).toBe(false)
  expect(game.ball.x).toBeGreaterThanOrEqual(empty.width * .7 + game.ball.r)
  const before = game.ball.x
  game.advance(.01, 0)
  expect(game.ball.x).not.toBe(before)
})

test('the paddle deflects a shot and stays inside the wall', () => {
  const { ball, paddle, advance } = createArena(empty)
  Object.assign(ball, { x: paddle.x + 10, y: paddle.y - ball.r - 1, vx: 0, vy: 384 })
  advance(1 / 60, 0)
  expect(ball.vy).toBeLessThan(0)
  expect(ball.vx).toBeLessThan(0)
  advance(1, 1)
  expect(paddle.x + paddle.width).toBe(empty.width)
  advance(2, -1)
  expect(paddle.x).toBe(0)
  expect(ball.x).toBeGreaterThanOrEqual(ball.r)
})

test('the SDK scene serves once per press from the moving paddle and overlays the edited wall', () => {
  const held = new Set(['right'])
  const game = createGame({
    wall: empty, players: 1, pressed: (_, action) => held.has(action),
    load: vi.fn(), save: vi.fn(), play: vi.fn(),
  })
  const rect = vi.fn(), arc = vi.fn()
  const ctx = { rect, arc, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
    save() {}, restore() {}, translate() {}, rotate() {} } as unknown as CanvasRenderingContext2D
  game.update(.1)
  held.add('primary')
  game.update(0)
  game.wallChanged!(shelf)
  game.drawDebug!(ctx)
  expect(rect).toHaveBeenCalledWith(300, 500, 200, 1)
  expect(arc.mock.calls[0][0]).toBe(460)
  game.update(.05)
  game.drawDebug!(ctx)
  expect(arc.mock.calls[1][0]).toBeLessThan(460)
})

const ramp = [{ x: 200, y: 400 }, { x: 400, y: 200 }, { x: 400, y: 400 }]
function outline(points: Point[]) {
  return { ...empty, objects: [makePolygon('outline', 'Outline', points)!] }
}

test.each([false, true])('a sloped face deflects the ball by its true normal (reversed %s)', reverse => {
  const game = createArena(outline(reverse ? ramp.toReversed() : ramp))
  const ball = Object.assign(game.ball, { x: 300, y: 274, vx: 0, vy: 384 })
  game.advance(.1, 0)
  expect(ball.vx).toBeCloseTo(-384)
  expect(ball.vy).toBeCloseTo(0)
  expect(game.sparks).toHaveLength(1)
  expect(game.sparks[0].x + game.sparks[0].y).toBeCloseTo(600)
})

test('a convex polygon corner reflects radially', () => {
  const game = createArena(outline(ramp))
  const ball = Object.assign(game.ball, { x: 415, y: 415, vx: -270, vy: -270 })
  game.advance(.05, 0)
  expect(ball.vx).toBeCloseTo(270)
  expect(ball.vy).toBeCloseTo(270)
  expect(game.sparks).toMatchObject([{ x: 400, y: 400 }])
})

test('a ball can enter a concave notch and hit both inner faces in one tick', () => {
  const game = createArena(empty)
  const ball = Object.assign(game.ball, { x: 312, y: 212, vx: -270, vy: -270 })
  game.setWall(outline([
    { x: 200, y: 100 }, { x: 500, y: 100 }, { x: 500, y: 200 },
    { x: 300, y: 200 }, { x: 300, y: 400 }, { x: 200, y: 400 },
  ]))
  expect([ball.x, ball.y]).toEqual([312, 212])
  game.advance(1 / 120, 0)
  expect(ball).toMatchObject({ x: 310, y: 210, vx: 270, vy: 270 })
})

test('live polygon edits displace an enclosed ball and discard old edges', () => {
  const game = createArena(empty)
  const launch = { ...game.ball }
  const cover = [{ x: 250, y: 400 }, { x: 550, y: 400 }, { x: 400, y: 590 }]
  expect(pointInPolygon(launch, cover)).toBe(true)
  game.setWall(outline(cover))
  expect(game.blocked).toBe(false)
  expect(pointInPolygon(game.ball, cover)).toBe(false)
  expect(game.ball.vx).toEqual(launch.vx)
  game.setWall(empty)
  game.serve()
  expect(game.ball).toEqual(launch)
})

test('overlapping paths have consistent winding even when traced in opposite directions', () => {
  const closePath = vi.fn(), moveTo = vi.fn(), lineTo = vi.fn()
  const ctx = { closePath, moveTo, lineTo } as unknown as CanvasRenderingContext2D
  appendShape(ctx, outline(ramp).objects[0])
  appendShape(ctx, outline(ramp.toReversed()).objects[0])
  expect(closePath).toHaveBeenCalledTimes(2)
  expect(moveTo.mock.calls).toEqual([[200, 400], [200, 400]])
  expect(lineTo.mock.calls).toEqual([[400, 200], [400, 400], [400, 200], [400, 400]])
})
