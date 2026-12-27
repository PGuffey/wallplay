import { appendShape } from './shape-path'
import type { Wall, Point } from '@wallplay/contracts'

export function drawPattern(canvas: HTMLCanvasElement, wall: Wall, grid: boolean,
  trace: Point[] = [], aim?: Point) {
  const ctx = canvas.getContext('2d')!
  const { width: w, height: h } = wall
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, w, h)
  if (grid) {
    ctx.strokeStyle = '#464646'
    ctx.lineWidth = 1
    ctx.beginPath()
    for (let x = 0; x < w; x += 100) { ctx.moveTo(x, 0); ctx.lineTo(x, h) }
    for (let y = 0; y < h; y += 100) { ctx.moveTo(0, y); ctx.lineTo(w, y) }
    ctx.stroke()
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 3
    ctx.strokeRect(2, 2, w - 4, h - 4)
    ctx.beginPath()
    ctx.moveTo(w/2 - 28, h/2); ctx.lineTo(w/2 + 28, h/2)
    ctx.moveTo(w/2, h/2 - 28); ctx.lineTo(w/2, h/2 + 28)
    ctx.stroke()
  }
  wall.objects.forEach(o => {
    ctx.lineWidth = 3
    ctx.strokeStyle = '#fff'
    ctx.beginPath()
    appendShape(ctx, o)
    ctx.stroke()
  })
  if (!trace.length && !aim) return
  ctx.strokeStyle = ctx.fillStyle = '#fff'
  ctx.lineWidth = 3
  ctx.beginPath()
  trace.forEach((p, i) => i ? ctx.lineTo(p.x,p.y) : ctx.moveTo(p.x,p.y))
  ctx.stroke()
  if (aim) {
    ctx.beginPath()
    ctx.moveTo(aim.x-12, aim.y)
    ctx.lineTo(aim.x+12, aim.y)
    ctx.moveTo(aim.x, aim.y-12)
    ctx.lineTo(aim.x, aim.y+12)
    ctx.stroke()
    if (trace.length) {
      ctx.save()
      ctx.setLineDash([10, 7])
      ctx.beginPath()
      ctx.moveTo(trace.at(-1)!.x, trace.at(-1)!.y)
      ctx.lineTo(aim.x, aim.y)
      ctx.stroke()
      ctx.restore()
    }
  }
  for (const p of trace) ctx.fillRect(p.x-5, p.y-5, 10, 10)
}
