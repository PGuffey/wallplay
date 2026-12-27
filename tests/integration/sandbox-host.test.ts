import { afterEach, expect, test, vi } from 'vitest'
import { wallLayout } from '@wallplay/contracts'
import type { Game, GameContext } from '@wallplay/game-sdk'
import { gameHost } from '../../apps/desktop/src/output/game-host'
import empty from '../fixtures/empty-wall.json'
import sample from '../fixtures/shelf-and-clock.json'

afterEach(() => { vi.unstubAllGlobals() })

function launch(hooks: Partial<Game> = {}) {
  const target = new EventTarget()
  const frames = new Map<number, FrameRequestCallback>()
  let id = 0, cpu = 0
  vi.stubGlobal('window', target)
  vi.stubGlobal('performance', { now: () => cpu })
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => {
    frames.set(++id, fn)
    return id
  })
  vi.stubGlobal('cancelAnimationFrame', (key: number) => frames.delete(key))
  const tick = (time: number) => {
    expect(frames.size).toBe(1)
    const [fn] = frames.values()
    frames.clear()
    fn(time)
  }
  const ctx = { save: vi.fn(), restore: vi.fn() }
  const frame = { getContext: () => ctx } as unknown as HTMLCanvasElement
  const present = vi.fn(() => { cpu += 15 })
  const fail = vi.fn(), metrics = vi.fn()
  let context: GameContext
  const game = {
    update: vi.fn(() => { cpu += 1 }), draw: vi.fn(() => { cpu += 2 }),
    resume: vi.fn(), pause: vi.fn(), dispose: vi.fn(), ...hooks,
  }
  const host = gameHost({ createGame(c) { context = c; return game } },
    'probe', wallLayout.parse(empty), 1, 0, frame, present, fail,
    { loadGame: vi.fn(), saveGame: vi.fn() }, metrics)
  return { host, game, tick, frames, metrics, present, fail, target, get context() { return context } }
}

test('slow motion affects simulation only and metrics exclude projection and paused time', () => {
  const { host, game, tick, frames, metrics } = launch()
  host.setSpeed(0.25)
  host.step()
  expect(game.update).not.toHaveBeenCalled()
  for (let time = 0; time <= 500; time += 50) tick(time)
  expect(game.update).toHaveBeenNthCalledWith(1, 0)
  expect(game.update).toHaveBeenLastCalledWith(0.0125)
  expect(metrics).toHaveBeenCalledExactlyOnceWith({ fps: 20, frameMs: 3 })
  host.setPaused(true)
  expect(frames.size).toBe(0)
  host.step()
  expect(game.update).toHaveBeenLastCalledWith(1 / 60)
  expect(game.resume).toHaveBeenCalledOnce()
  expect(game.pause).toHaveBeenCalledTimes(2)
  expect(frames.size).toBe(0)
  host.setPaused(false)
  tick(6000)
  expect(game.update).toHaveBeenLastCalledWith(0)
  expect(metrics).toHaveBeenCalledOnce()
  host.setSpeed(1)
  tick(6200)
  expect(game.update).toHaveBeenLastCalledWith(0.1)
  host.dispose()
  expect(frames.size).toBe(0)
})

test('immediately paused games redraw live edits from immutable snapshots without advancing', () => {
  const wallChanged = vi.fn(), drawDebug = vi.fn()
  const { host, game, context, frames, present, tick } = launch({ wallChanged, drawDebug })
  host.setPaused(true)
  expect(present).toHaveBeenCalledOnce()
  const previous = context.wall
  const next = wallLayout.parse(sample)
  expect(host.setWall(next)).toBe(true)
  expect(wallChanged).toHaveBeenCalledExactlyOnceWith(next)
  expect(wallChanged.mock.calls[0][0]).toBe(context.wall)
  next.objects[0].x += 50
  expect(context.wall).toEqual(sample)
  expect(previous).toEqual(empty)
  for (const value of [context.wall, context.wall.objects, ...context.wall.objects]) {
    expect(Object.isFrozen(value)).toBe(true)
  }
  expect(present).toHaveBeenCalledTimes(2)
  expect(game.update).not.toHaveBeenCalled()
  expect(frames.size).toBe(0)
  const overlay = { save: vi.fn(), restore: vi.fn() } as unknown as CanvasRenderingContext2D
  expect(host.hasLiveWall).toBe(true)
  expect(host.hasDebug).toBe(true)
  host.drawDebug(overlay)
  expect(drawDebug).toHaveBeenCalledExactlyOnceWith(overlay)
  expect(overlay.restore).toHaveBeenCalledOnce()
  host.setPaused(false)
  expect(host.setWall(wallLayout.parse(empty))).toBe(true)
  tick(0)
  expect(present).toHaveBeenCalledTimes(3)
  host.dispose()
  host.drawDebug(overlay)
  expect(drawDebug).toHaveBeenCalledOnce()
})

test('legacy games signal a required restart and retain their initial snapshot', () => {
  const { host, context } = launch()
  expect(host.hasLiveWall).toBe(false)
  expect(host.hasDebug).toBe(false)
  expect(host.setWall(wallLayout.parse(sample))).toBe(false)
  expect(context.wall).toEqual(empty)
  host.dispose()
})

test('failed debug draws restore the overlay and stop the game exactly once', () => {
  const { host, game, frames, fail } = launch({ drawDebug() { throw Error('bad overlay') } })
  const overlay = { save: vi.fn(), restore: vi.fn() } as unknown as CanvasRenderingContext2D
  host.drawDebug(overlay)
  expect(overlay.restore).toHaveBeenCalledOnce()
  expect(fail).toHaveBeenCalledExactlyOnceWith('Error: bad overlay')
  host.dispose()
  host.setPaused(true)
  host.step()
  expect(game.dispose).toHaveBeenCalledOnce()
  expect(game.update).not.toHaveBeenCalled()
  expect(frames.size).toBe(0)
})

test('editing a field and using command shortcuts do not steer the game', () => {
  const { context, target, host } = launch()
  const key = (ctrlKey = false) => Object.assign(new Event('keydown', { cancelable: true }), { code: 'KeyS', ctrlKey })
  expect(target.dispatchEvent(key(true))).toBe(true)
  Object.assign(target, { closest: () => ({}) })
  expect(target.dispatchEvent(key())).toBe(true)
  expect(context.pressed(2, 'down')).toBe(false)
  Object.assign(target, { closest: () => null })
  expect(target.dispatchEvent(key())).toBe(false)
  expect(context.pressed(2, 'down')).toBe(true)
  host.setPaused(true)
  expect(context.pressed(2, 'down')).toBe(false)
  host.dispose()
})
