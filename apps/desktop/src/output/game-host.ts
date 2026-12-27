import type { Wall } from '@wallplay/contracts'
import type { Game, GameModule } from '@wallplay/game-sdk'
import type { Desktop } from '../bridge'
import { audio } from './audio'
import { input } from './input'

export function gameHost(
  module: GameModule, id: string, wall: Wall, players: number, volume: number,
  frame: HTMLCanvasElement, present: () => void, fail: (message: string) => void,
  bridge: Pick<Desktop, 'loadGame' | 'saveGame'> = window.desktop,
) {
  const controls = input(window)
  const sounds = audio(volume)
  let request = 0, last = 0, paused = false, active = true
  let game: Game
  const ctx = frame.getContext('2d')!
  const snapshot = structuredClone(wall)
  snapshot.objects.forEach(o => Object.freeze(o))
  Object.freeze(snapshot.objects)
  try {
    game = module.createGame({
      wall: Object.freeze(snapshot), players, pressed: controls.pressed, play: sounds.play,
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
  function tick(time: number) {
    if (!active || paused) return
    try {
      game.update(last ? Math.min((time - last) / 1000, 0.1) : 0)
      last = time
      ctx.save()
      try { game.draw(ctx) } finally { ctx.restore() }
      present()
      request = requestAnimationFrame(tick)
    } catch (error) {
      dispose()
      fail(String(error))
    }
  }
  request = requestAnimationFrame(tick)
  return {
    dispose,
    setPaused(value: boolean) {
      if (!active || paused === value) return
      paused = value
      controls.clear()
      if (value) {
        cancelAnimationFrame(request)
        sounds.pause()
        game.pause()
      } else {
        last = 0
        game.resume()
        sounds.resume()
        request = requestAnimationFrame(tick)
      }
    },
  }
}
