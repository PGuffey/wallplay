import type { Wall, WallObject } from '@wallplay/contracts'

export type Action = 'left' | 'right' | 'up' | 'down' | 'primary' | 'secondary'
export interface GameContext {
  wall: Readonly<Omit<Wall, 'objects'>> & { readonly objects: readonly Readonly<WallObject>[] }
  players: number
  pressed(player: number, action: Action): boolean
  play(sound: string): void
  load(): Promise<unknown>
  save(data: unknown): Promise<void>
}

export interface Game {
  update(seconds: number): void
  draw(ctx: CanvasRenderingContext2D): void
  pause(): void
  resume(): void
  dispose(): void
}

export type GameModule = { createGame(context: GameContext): Game }
