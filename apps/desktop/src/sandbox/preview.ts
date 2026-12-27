import type { Quad, Wall } from '@wallplay/contracts'
import type { GameModule } from '@wallplay/game-sdk'
import { projector } from '@wallplay/projection'
import { gameHost, type FrameMetrics } from '../output/game-host'
import type { Desktop } from '../bridge'

export type Target = { width: number; height: number }
export type Features = { hasDebug: boolean; hasLiveWall: boolean }
export type PreviewOptions = {
  wall: Wall; target: Target; debug: boolean; speed: number; paused: boolean
}

// The projector and the editor use the same centered, undistorted area.
export function viewport(wall: Target, target: Target) {
  const ratio = (wall.width / wall.height) / (target.width / target.height)
  const x = Math.max(0, (1 - ratio) / 2)
  const y = Math.max(0, (1 - 1 / ratio) / 2)
  const corners: Quad = [{ x, y }, { x: 1-x, y }, { x: 1-x, y: 1-y }, { x, y: 1-y }]
  return { corners, inset: y*100 + '% ' + x*100 + '%' }
}

// Survive a quick restart, but never read or overwrite normal game progress.
export function sessionSaves(): Pick<Desktop, 'loadGame' | 'saveGame'> {
  const values = new Map<string, unknown>()
  return {
    loadGame: async id => structuredClone(values.get(id) ?? null),
    saveGame: async (id, data) => { values.set(id, structuredClone(data)) },
  }
}

function outlines(ctx: CanvasRenderingContext2D, wall: Wall) {
  ctx.lineWidth = wall.width / 440
  ctx.strokeStyle = '#ff5da2'
  for (const o of wall.objects) {
    ctx.beginPath()
    if (o.kind === 'circle') ctx.arc(o.x + o.width/2, o.y + o.height/2, o.width/2, 0, 2*Math.PI)
    else ctx.rect(o.x, o.y, o.width, o.height)
    ctx.stroke()
  }
}

export function createPreview(
  screen: HTMLCanvasElement, overlay: HTMLCanvasElement,
  saves: ReturnType<typeof sessionSaves>, initial: PreviewOptions,
  ready: (features: Features | null) => void,
  sample: (metrics: FrameMetrics) => void, fail: (message: string) => void,
) {
  const output = projector(screen)
  const ctx = overlay.getContext('2d')!
  const source = document.createElement('canvas')
  let options = initial
  let corners = viewport(options.wall, options.target).corners
  let host: ReturnType<typeof gameHost> | undefined
  let game: { module: GameModule; id: string; players: number } | undefined
  let generation = 0

  function present() {
    output.draw(source, corners)
    if (options.debug && host) {
      ctx.clearRect(0, 0, overlay.width, overlay.height)
      ctx.beginPath()
      if (host.hasDebug) host.drawDebug(ctx)
      else outlines(ctx, options.wall)
    }
  }
  function stop() {
    const current = host
    host = undefined
    current?.dispose()
  }
  function start() {
    if (!game) return
    stop()
    const { wall, speed, paused } = options
    source.width = wall.width
    source.height = wall.height
    host = gameHost(game.module, game.id, wall, game.players, .5, source, present, fail, saves, sample)
    ready({ hasDebug: host.hasDebug, hasLiveWall: host.hasLiveWall })
    host.setSpeed(speed)
    host.setPaused(paused)
  }
  return {
    async load(loadModule: () => Promise<GameModule>, id: string, players: number) {
      const run = ++generation
      ready(null)
      game = undefined
      try {
        stop()
        const module = await loadModule()
        if (run !== generation) return
        game = { module, id, players }
        start()
      } catch (e) { if (run === generation) fail(String(e)) }
    },
    sync(next: PreviewOptions) {
      const prev = options
      options = next
      if (prev.target !== next.target || prev.wall !== next.wall) {
        corners = viewport(next.wall, next.target).corners
      }
      if (!host) return
      if (prev.wall !== next.wall && (prev.wall.width !== next.wall.width ||
          prev.wall.height !== next.wall.height || !host.setWall(next.wall))) {
        try { start() } catch (e) { fail(String(e)) }
        return
      }
      host.setPaused(next.paused)
      host.setSpeed(next.speed)
      if (next.paused && (prev.target !== next.target || next.debug !== prev.debug)) present()
    },
    step() { host?.setPaused(true); host?.step() },
    dispose() {
      generation++
      try { stop() } finally { output.dispose() }
    },
  }
}
