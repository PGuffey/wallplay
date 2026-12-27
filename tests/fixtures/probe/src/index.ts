import type { Game, GameContext } from '@wallplay/game-sdk'

// Test-only lifecycle probe, outside the games/ workspace and production catalog.
export const events: string[] = []
export function createGame(context: GameContext): Game {
  events.push('init:' + context.players)
  return {
    update() { events.push(context.pressed(1, 'left') ? 'left' : 'update') },
    draw() { events.push('draw') },
    pause() { events.push('pause') },
    resume() { events.push('resume') },
    dispose() { events.push('dispose') },
  }
}
