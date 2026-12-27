import { expect, test } from 'vitest'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { storage } from '../../apps/desktop/src/main/storage'

test('saved layouts are shared, display profiles and game saves stay isolated', async () => {
  const store = storage(await mkdtemp(join(tmpdir(), 'wallplay-test-')))
  const setup = structuredClone(await store.load('1'))
  setup.wall.name = 'Test studio'
  setup.profile.corners[0].y = 0.15
  await store.save(setup)
  expect(await store.load('1')).toEqual(setup)
  const other = await store.load('2')
  expect(other.wall).toEqual(setup.wall)
  expect(other.profile.corners[0].y).toBe(0)
  await store.saveGame('first',{score:7})
  expect(await store.loadGame('second')).toBeNull()
  expect(await store.loadGame('first')).toEqual({score:7})
  expect(() => store.loadGame('../invalid')).toThrow()
})
