import type { Wall } from '@wallplay/contracts'
import type { Game, GameContext, GameModule } from '@wallplay/game-sdk'
import type { Desktop } from '../bridge'
import { audio } from './audio'
import { input } from './input'

export type FrameMetrics = { fps: number; frameMs: number }

function snapshot(wall: Wall): GameContext['wall'] {
  const copy = structuredClone(wall)
  for (const o of copy.objects) {
    if (o.kind === 'polygon') {
      o.points.forEach(p => Object.freeze(p))
      Object.freeze(o.points)
    }
    Object.freeze(o)
  }
  Object.freeze(copy.objects)
  return Object.freeze(copy)
}

export function gameHost(
  module: GameModule, id: string, wall: Wall, players: number, volume: number,
  frame: HTMLCanvasElement, present: () => void, fail: (message: string) => void,
  bridge: Pick<Desktop, 'loadGame' | 'saveGame'> = window.desktop,
  onMetrics?: (metrics: FrameMetrics) => void,
) {
  const controls = input(window)
  const sounds = audio(volume)
  let request = 0, paused = false, active = true, rendered = false
  let speed = 1, last: number | undefined
  let elapsed = 0, samples = 0, cost = 0
  let game: Game
  const ctx = frame.getContext('2d')!
  let current = snapshot(wall)
  try {
    game = module.createGame({
      get wall() { return current },
      players, pressed: controls.pressed,
      play(sound) { if (active && !paused) sounds.play(sound) },
      load: () => bridge.loadGame(id), save: data => bridge.saveGame(id, data),
    })
  } catch (error) {
    controls.dispose()
    sounds.dispose()
    throw error
  }
  function dispose() {
    if (!active) return
    active = false
    cancelAnimationFrame(request)
    controls.dispose()
    sounds.dispose()
    game.dispose()
  }
  function run(action: () => void) {
    if (!active) return
    try { action() }
    catch (error) {
      dispose()
      fail(String(error))
    }
  }
  function draw() {
    ctx.save()
    try { game.draw(ctx) } finally { ctx.restore() }
    rendered = true
  }
  function tick(time: number) {
    if (!active || paused) return
    run(() => {
      const delta = last === undefined ? 0 : time - last
      last = time
      const start = onMetrics ? performance.now() : 0
      game.update(Math.min(delta / 1000, 0.1) * speed)
      draw()
      // Measure real animation cadence and CPU time, excluding projection and debug overlays.
      if (onMetrics && delta > 0) {
        cost += performance.now() - start
        samples++
        elapsed += delta
        if (elapsed >= 500) {
          onMetrics({ fps: samples * 1000 / elapsed, frameMs: cost / samples })
          elapsed = samples = cost = 0
        }
      }
      present()
      if (active && !paused) request = requestAnimationFrame(tick)
    })
  }
  request = requestAnimationFrame(tick)
  return {
    dispose,
    setPaused(value: boolean) {
      if (paused === value) return
      run(() => {
        paused = value
        controls.clear()
        if (value) {
          cancelAnimationFrame(request)
          sounds.pause()
          game.pause()
          if (!rendered) { draw(); present() }
        } else {
          last = undefined
          elapsed = samples = cost = 0
          game.resume()
          sounds.resume()
          request = requestAnimationFrame(tick)
        }
      })
    },
    setSpeed(factor: number) {
      if (Number.isFinite(factor) && factor > 0) speed = factor
    },
    step() {
      if (!paused) return
      run(() => {
        // Temporarily resume the simulation only. Leave audio and the frame loop suspended.
        game.resume()
        try { game.update(1 / 60) } finally { game.pause() }
        draw()
        present()
      })
    },
    hasLiveWall: !!game.wallChanged,
    setWall(next: Wall) {
      if (!active || !game.wallChanged) return false
      run(() => {
        current = snapshot(next)
        game.wallChanged!(current)
        if (paused) { draw(); present() }
      })
      return true
    },
    hasDebug: !!game.drawDebug,
    drawDebug(overlay: CanvasRenderingContext2D) {
      if (!game.drawDebug) return
      run(() => {
        overlay.save()
        try { game.drawDebug!(overlay) } finally { overlay.restore() }
      })
    },
  }
}
