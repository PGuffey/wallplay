import { expect, test, vi } from 'vitest'
import { maxPolygonPoints, wallLayout, wallObject, type Point } from '@wallplay/contracts'
import { fitObject, intersectsRect, makePolygon, pointInPolygon, polygonVertices, signedArea } from '@wallplay/geometry'
import type { GameContext } from '@wallplay/game-sdk'
import { gameHost } from '../../apps/desktop/src/output/game-host'
import { blockedCells } from '../../games/tetris/src/mapping/blocked-cells'
import empty from '../fixtures/empty-wall.json'

const corner: Point[] = [
  { x:100, y:100 }, { x:400, y:100 }, { x:400, y:200 },
  { x:200, y:200 }, { x:200, y:400 }, { x:100, y:400 },
]
const outline = makePolygon('corner', 'Corner', corner)!

test('a concave outline retains its vertex order in either winding, including after saving', () => {
  expect(signedArea(corner)).toBe(50000)
  for (const vertices of [corner, corner.toReversed()]) {
    const polygon = makePolygon('corner', 'Corner', vertices)!
    expect(polygon).toMatchObject({ x:100, y:100, width:300, height:300, kind:'polygon' })
    expect(polygonVertices(polygon)).toEqual(vertices)
    const wall = { ...empty, objects:[polygon] }
    expect(wallLayout.parse(JSON.parse(JSON.stringify(wall)))).toEqual(wall)
    expect(pointInPolygon({ x:150, y:250 }, vertices)).toBe(true)
    expect(pointInPolygon({ x:200, y:350 }, vertices)).toBe(true) // on vertical edge
    expect(pointInPolygon({ x:200, y:200 }, vertices)).toBe(true) // concave vertex
    expect(pointInPolygon({ x:300, y:300 }, vertices)).toBe(false) // notch
    expect(pointInPolygon({ x:50, y:200 }, vertices)).toBe(false)
  }
  expect(signedArea(corner.toReversed())).toBe(-50000)
})

test('polygons reject crossing, touching, doubled-back, collapsed and repeated edges', () => {
  const a = { x:0, y:0 }, b = { x:100, y:0 }, c = { x:100, y:100 }, d = { x:0, y:100 }
  const middle = { x:50, y:50 }, top = { x:50, y:0 }
  for (const points of [
    [], [a,b], [a,b,top], [a,middle,c], [a,c,b,d], [a,b,c,top,d],
    [a,b,top,c,d], [a,b,b,c,d], [a,b,c,d,a], [a,middle,b,c,middle,d],
    [a,b,c,{ x:-1, y:80 }], [a,b,{ x:40, y:NaN }],
  ]) expect(makePolygon('shape', 'Shape', points), JSON.stringify(points)).toBeUndefined()
  expect(makePolygon('shape', 'Shape', [a,top,b,c,d])).toBeDefined()
  const ring = (n: number) => Array.from({ length:n }, (_, i) => ({
    x: 100 + 90 * Math.cos(i * 2 * Math.PI / n), y: 100 + 90 * Math.sin(i * 2 * Math.PI / n),
  }))
  expect(makePolygon('shape', 'Shape', ring(maxPolygonPoints))).toBeDefined()
  expect(makePolygon('shape', 'Shape', ring(maxPolygonPoints + 1))).toBeUndefined()
})

test('stored outlines must fit their box tightly and respect wall limits', () => {
  for (const points of [
    undefined, [], outline.points.map(p => ({ ...p, x:p.x * 0.9 })),
    outline.points.map(p => ({ ...p, y:0.2 + p.y * 0.8 })),
    outline.points.map(p => ({ ...p, y:p.y * 1.1 })),
    [...outline.points, outline.points[0]],
  ]) expect(wallObject.safeParse({ ...outline, points }).success).toBe(false)
  expect(wallObject.safeParse({ ...outline, kind:'rectangle' }).success).toBe(false)
  expect(wallLayout.safeParse({ ...empty, objects:[{ ...outline, x:550 }] }).success).toBe(false)
})

test('move and resize only transform the bounding box, preserving the local vertices', () => {
  const moved = fitObject({ ...outline, x:750, y:-50, width:150, height:600 }, empty)
  if (moved.kind !== 'polygon') throw Error('Lost polygon data')
  expect(moved.points).toEqual(outline.points)
  expect(polygonVertices(moved)).toEqual([
    { x:650,y:0 }, { x:800,y:0 }, { x:800,y:200 },
    { x:700,y:200 }, { x:700,y:600 }, { x:650,y:600 },
  ])
})

test('grid occupancy leaves the concave cutout clear and excludes edge-only contact', () => {
  const wall = wallLayout.parse({ ...empty, objects:[outline] })
  expect(blockedCells(wall, 8, 6).map(row => row.map(cell => cell ? '#' : '.').join('')))
    .toEqual(['........', '.###....', '.#......', '.#......', '........', '........'])
  expect(intersectsRect(outline, { x:110,y:110,width:50,height:50 })).toBe(true)
  expect(intersectsRect(outline, { x:0,y:0,width:500,height:500 })).toBe(true)
  expect(intersectsRect(outline, { x:250,y:200,width:50,height:50 })).toBe(false)
  const triangle = makePolygon('triangle', 'Ramp', [{ x:0,y:0 }, { x:300,y:0 }, { x:0,y:300 }])!
  expect(intersectsRect(triangle, { x:100,y:200,width:80,height:80 })).toBe(false)
  expect(intersectsRect(triangle, { x:100,y:199,width:80,height:80 })).toBe(true)
  const strip = makePolygon('strip', 'Strip', [
    { x:0,y:0 }, { x:10,y:0 }, { x:310,y:300 }, { x:300,y:300 },
  ])!
  expect(intersectsRect(strip, { x:100,y:100,width:40,height:80 })).toBe(true)
})

test('initial and live game wall snapshots freeze each nested vertex without freezing editor data', () => {
  const wall = wallLayout.parse({ ...empty, objects:[outline] })
  vi.stubGlobal('window', new EventTarget())
  vi.stubGlobal('requestAnimationFrame', () => 1)
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  try {
    const game = { resume:vi.fn(), pause:vi.fn(), update:vi.fn(), draw:vi.fn(), dispose:vi.fn(), wallChanged:vi.fn() }
    const createGame = vi.fn<(context: GameContext) => typeof game>(() => game)
    const host = gameHost({ createGame }, 'test', wall, 1, 0, { getContext: () => ({}) } as unknown as HTMLCanvasElement,
      vi.fn(), vi.fn(), { loadGame:vi.fn(), saveGame:vi.fn() })
    const context = createGame.mock.calls[0][0]
    const before = context.wall
    host.setWall(wall)
    expect(context.wall).not.toBe(before)
    for (const { objects } of [before, context.wall]) {
      const o = objects[0]
      if (o.kind !== 'polygon') throw Error('Lost polygon data')
      expect(Object.isFrozen(o.points)).toBe(true)
      expect(o.points.every(Object.isFrozen)).toBe(true)
    }
    const editable = wall.objects[0]
    if (editable.kind !== 'polygon') throw Error('Lost polygon data')
    expect(Object.isFrozen(editable.points)).toBe(false)
    host.dispose()
  } finally { vi.unstubAllGlobals() }
})
