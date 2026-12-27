import type { Wall } from '@wallplay/contracts'

export function drawPattern(canvas: HTMLCanvasElement, wall: Wall, grid: boolean) {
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
    if (o.kind === 'circle') ctx.arc(o.x + o.width / 2, o.y + o.height / 2, o.width / 2, 0, Math.PI * 2)
    else ctx.rect(o.x, o.y, o.width, o.height)
    ctx.stroke()
  })
}
