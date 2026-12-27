import { expect, test, vi } from 'vitest'
import { wallLayout } from '@wallplay/contracts'
import { catalog } from '../../apps/desktop/src/output/catalog'
import { gameHost } from '../../apps/desktop/src/output/game-host'
import empty from '../fixtures/empty-wall.json'
import manifest from '../fixtures/probe/game.json'
import * as probe from '../fixtures/probe/src'

test('catalog validates manifests and never launches a game during discovery', () => {
  const load = vi.fn(async () => probe)
  const result = catalog({
    'probe/game.json':manifest, 'duplicate/game.json':manifest,
    'new/game.json':{...manifest,apiVersion:2}, 'missing/game.json':{...manifest,id:'other'},
  }, { 'probe/src/index.ts':load })
  expect(load).not.toHaveBeenCalled()
  expect(result.games).toHaveLength(1)
  expect(result.errors.join(' ')).toMatch(/Duplicate.*apiVersion.*Missing entry/)
})

test('launch, pause, resume, exit and relaunch release the frame loop and keys', () => {
  const target = new EventTarget()
  const listen = vi.spyOn(target,'addEventListener')
  const remove = vi.spyOn(target,'removeEventListener')
  let nextId = 0
  const frames = new Map<number,FrameRequestCallback>()
  vi.stubGlobal('window',target)
  vi.stubGlobal('requestAnimationFrame',(callback: FrameRequestCallback) => {
    frames.set(++nextId,callback)
    return nextId
  })
  vi.stubGlobal('cancelAnimationFrame',(id: number) => frames.delete(id))
  const step = () => {
    const batch = [...frames.values()]
    frames.clear()
    batch.forEach(callback => callback(performance.now()))
  }
  const frame = {getContext:() => ({save:vi.fn(),restore:vi.fn()})} as unknown as HTMLCanvasElement
  const present = vi.fn()
  try {
    for (let i=0; i<2; i++) {
      probe.events.length = 0
      const host = gameHost(probe,manifest.id,wallLayout.parse(empty),2,0.5,frame,present,
        message => { throw Error(message) },{loadGame:vi.fn(),saveGame:vi.fn()})
      target.dispatchEvent(Object.assign(new Event('keydown'),{code:'ArrowLeft'}))
      step()
      host.setPaused(true)
      expect(frames.size).toBe(0)
      host.setPaused(false)
      step()
      host.dispose()
      host.dispose()
      expect(frames.size).toBe(0)
      expect(probe.events).toEqual(['init:2','left','draw','pause','resume','update','draw','dispose'])
    }
    expect(remove.mock.calls).toEqual(listen.mock.calls)
    expect(present).toHaveBeenCalledTimes(4)
  } finally { vi.unstubAllGlobals() }
})
