import type { Game, GameContext } from '@wallplay/game-sdk'
import { polygonVertices } from '@wallplay/geometry'
import { appendShape } from '../output/shape-path'
import { createArena } from './physics'

type Arena = ReturnType<typeof createArena>
type Canvas = CanvasRenderingContext2D
const tau = 2 * Math.PI

function surfaces(ctx: Canvas, { wall }: Arena) {
  ctx.beginPath()
  for (const object of wall.objects) appendShape(ctx, object)
}

function field(ctx: Canvas, arena: Arena) {
  const { width, height, objects } = arena.wall
  const r = arena.ball.r
  ctx.fillStyle = '#070b12'
  ctx.fillRect(0, 0, width, height)
  const cell = r * 5
  ctx.beginPath()
  for (let x = width / 2 % cell; x < width; x += cell) {
    ctx.moveTo(x, 0)
    ctx.lineTo(x, height)
  }
  for (let y = height / 2 % cell; y < height; y += cell) {
    ctx.moveTo(0, y)
    ctx.lineTo(width, y)
  }
  ctx.lineWidth = r * .09
  ctx.strokeStyle = '#12202c'
  ctx.stroke()
  ctx.fillStyle = '#344857'
  for (let x = width / 2 % (2 * cell); x < width; x += cell * 2) {
    for (let y = height / 2 % (2 * cell); y < height; y += cell * 2) {
      ctx.fillRect(x - r * .3, y - r * .06, r * .6, r * .12)
      ctx.fillRect(x - r * .06, y - r * .3, r * .12, r * .6)
    }
  }
  if (!objects.length) return

  // Clip the hatching once for the union of all solids, including overlaps.
  surfaces(ctx, arena)
  ctx.save()
  ctx.fillStyle = '#1d2e40'
  ctx.fill()
  ctx.clip()
  ctx.beginPath()
  for (let x = -height; x < width; x += 1.3 * r) {
    ctx.moveTo(x, height)
    ctx.lineTo(x + height, 0)
  }
  ctx.lineWidth = r * .22
  ctx.strokeStyle = '#2d445a'
  ctx.stroke()
  ctx.restore()
  surfaces(ctx, arena)
  ctx.strokeStyle = '#88a9c0'
  ctx.lineWidth = r * .18
  ctx.stroke()

  ctx.fillStyle = '#c5e8f8'
  for (const object of objects) {
    const { x, y, width: w, height: h, kind } = object
    const n = Math.min(r, w / 4, h / 4)
    if (kind === 'polygon') {
      for (const p of polygonVertices(object)) ctx.fillRect(p.x - n * .24, p.y - n * .24, n * .48, n * .48)
      continue
    }
    for (const sign of [1, -1]) {
      const px = sign === 1 ? x : x + w, py = sign === 1 ? y : y + h
      if (kind === 'circle') {
        ctx.fillRect(x + w / 2 - n, py - n * .14, 2 * n, n * .28)
        ctx.fillRect(px - n * .14, y + h / 2 - n, n * .28, 2 * n)
      } else {
        ctx.fillRect(px, y - n * .14, sign * 1.5 * n, n * .28)
        ctx.fillRect(px, y + h - n * .14, sign * 1.5 * n, n * .28)
      }
    }
  }
}

function draw(ctx: Canvas, arena: Arena) {
  field(ctx, arena)
  const { ball, trail, paddle, sparks, wall } = arena
  const { r, x, y } = ball
  const { x: px, y: py, width: w, height: h } = paddle
  ctx.fillStyle = '#94adb8'
  ctx.fillRect(px + .3 * r, py + .3 * r, w - .6 * r, h)
  ctx.fillStyle = '#fff9e9'
  ctx.fillRect(px, py, w, h - .1 * r)
  ctx.fillStyle = '#348590'
  for (const offset of [.7, 1.1, 12.7, 13.1]) ctx.fillRect(px + offset * r, py, .2 * r, r)
  if (arena.blocked) {
    ctx.fillStyle = '#fff9e9'
    ctx.font = (r * 1.4) + 'px monospace'
    ctx.textAlign = 'center'
    ctx.fillText('Make room for the ball', wall.width / 2, wall.height / 2)
    return
  }

  ctx.fillStyle = '#1be4ff'
  trail.forEach((p, i) => {
    const t = 1 - i / 10
    const size = r * t
    ctx.globalAlpha = .7 * t
    ctx.fillRect(p.x - size / 2, p.y - size / 2, size, size)
  })
  ctx.globalAlpha = 1
  ctx.shadowBlur = 1.3 * r
  ctx.shadowColor = '#00e8ff'
  ctx.fillRect(x - r, y - .6 * r, 2 * r, 1.2 * r)
  ctx.fillRect(x - .6 * r, y - r, 1.2 * r, 2 * r)
  ctx.shadowBlur = 0
  ctx.fillStyle = '#e2ffff'
  ctx.fillRect(x - .55 * r, y - .55 * r, 1.1 * r, 1.1 * r)

  ctx.fillStyle = '#ffb950'
  for (const hit of sparks) {
    const t = hit.age / 32, d = r * (.6 + 4 * t), size = r * .55 * (1 - t)
    for (let i = 0; i < 8; i++) {
      const angle = tau * i / 8
      ctx.fillRect(hit.x + d * Math.cos(angle) - size / 2, hit.y + d * Math.sin(angle) - size / 2,
        size, size)
    }
  }
}

function debug(ctx: Canvas, arena: Arena) {
  const { paddle, ball: { x, y, r, vx, vy } } = arena
  surfaces(ctx, arena)
  ctx.rect(paddle.x, paddle.y, paddle.width, paddle.height)
  ctx.strokeStyle = '#ff5da2'
  ctx.lineWidth = r * .24
  ctx.stroke()
  if (arena.blocked) return
  ctx.beginPath()
  ctx.arc(x, y, r, 0, tau)
  ctx.stroke()
  // The arrow spans the velocity vector for the next quarter second.
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(Math.atan2(vy, vx))
  const len = Math.hypot(vx, vy) / 4
  ctx.beginPath()
  ctx.moveTo(r, 0)
  ctx.lineTo(len, 0)
  ctx.lineTo(len - r, -r * .6)
  ctx.moveTo(len, 0)
  ctx.lineTo(len - r, r * .6)
  ctx.strokeStyle = '#ffdf65'
  ctx.stroke()
  ctx.restore()
}

// Developer-only scene. All time and input come from the same host as a registered game.
export function createGame(context: GameContext): Game {
  const arena = createArena(context.wall)
  let held = false
  return {
    update(seconds) {
      const primary = context.pressed(1, 'primary')
      if (primary && !held) arena.serve()
      held = primary
      arena.advance(seconds, Number(context.pressed(1, 'right')) - Number(context.pressed(1, 'left')))
    },
    draw: ctx => draw(ctx, arena),
    drawDebug: ctx => debug(ctx, arena),
    wallChanged: arena.setWall,
    pause() { held = false },
    resume() {},
    dispose() {},
  }
}
