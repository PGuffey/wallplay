import { expect, test } from 'vitest'
import { mkdtemp } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { wallLayout } from '@wallplay/contracts'
import { storage } from '../../apps/desktop/src/main/storage'
import { sessionSaves, viewport } from '../../apps/desktop/src/sandbox/preview'
import sample from '../fixtures/shelf-and-clock.json'

test('named sandbox layouts survive relaunch without changing studio calibration or game saves', async () => {
  const root = await mkdtemp(join(tmpdir(), 'wallplay-sandbox-'))
  const store = storage(root)
  const real = await store.load('7')
  await store.save(real)
  await store.saveGame('test', { lives: 4 })
  expect(await store.sandboxLayouts()).toEqual([])
  const layout = wallLayout.parse({ ...sample, id: 'test-1' })
  await store.saveSandbox([layout])
  await expect(store.saveSandbox([layout, layout])).rejects.toThrow()
  await expect(store.saveSandbox([{ ...layout, width: 20 }])).rejects.toThrow()
  expect(await storage(root).sandboxLayouts()).toEqual([layout])
  const sandbox = sessionSaves()
  expect(await sandbox.loadGame('test')).toBeNull()
  const state = { lives: 1 }
  await sandbox.saveGame('test', state)
  state.lives = 2
  expect(await sandbox.loadGame('test')).toEqual({ lives: 1 })
  expect(await sandbox.loadGame('another')).toBeNull()
  expect(await sessionSaves().loadGame('test')).toBeNull()
  expect(await store.loadGame('test')).toEqual({ lives: 4 })
  expect(await store.load('7')).toEqual(real)
})

test('the preview stays centered and preserves wall aspect on wide, portrait and matching targets', () => {
  for (const target of [{ width: 1920, height: 1080 }, { width: 1080, height: 1920 }, sample]) {
    const { corners: [a, b, c] } = viewport(sample, target)
    expect(a.x + c.x).toBeCloseTo(1)
    expect(a.y + c.y).toBeCloseTo(1)
    expect(Math.min(a.x, a.y)).toBe(0)
    expect((b.x-a.x)*target.width/sample.width).toBeCloseTo((c.y-b.y)*target.height/sample.height)
  }
})
