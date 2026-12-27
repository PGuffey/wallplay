import { expect, test } from 'vitest'
import { readFileSync } from 'node:fs'
import { projectionProfile, schemas, wallLayout } from '@wallplay/contracts'
import { homography, identityCorners, mapPoint } from '@wallplay/geometry'
import { blockedCells } from '../../games/tetris/src/mapping/blocked-cells'
import empty from '../fixtures/empty-wall.json'
import sample from '../fixtures/shelf-and-clock.json'

test('checked-in schemas match the public data contracts', () => {
  for (const [name, schema] of Object.entries(schemas)) {
    const file = 'packages/contracts/schemas/' + name + '.v1.schema.json'
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(schema)
  }
})

test('wall validation rejects malformed geometry and duplicate IDs', () => {
  const bad = (change: object) => ({ ...sample, objects: [{ ...sample.objects[0], ...change }] })
  for (const invalid of [bad({x:-1}), bad({height:100}), bad({y:550}),
    { ...sample, objects:[...sample.objects,sample.objects[0]] }, { ...sample, version:2 }]) {
    expect(wallLayout.safeParse(invalid).success).toBe(false)
  }
})

test('display correction leaves wall-space occupancy unchanged', () => {
  const wall = wallLayout.parse(sample)
  expect(blockedCells(wallLayout.parse(empty), 8, 6).flat().some(Boolean)).toBe(false)
  const before = blockedCells(wall,8,6)
  expect(before.flat().filter(Boolean)).toHaveLength(8)
  const corners = identityCorners()
  corners[0] = {x:.1,y:.2}
  corners[2] = {x:.82,y:.96}
  const profile = projectionProfile.parse({version:1,id:'a',layoutId:wall.id,displayId:'1',corners})
  const matrix = homography(profile.corners)
  identityCorners().forEach((p,i) => {
    const q = mapPoint(matrix,p)
    expect(q.x).toBeCloseTo(corners[i].x)
    expect(q.y).toBeCloseTo(corners[i].y)
  })
  expect(blockedCells(wall,8,6)).toEqual(before)
  expect(() => blockedCells(wall,0,6)).toThrow()
  expect(projectionProfile.safeParse({...profile,corners:corners.reverse()}).success).toBe(false)
})
