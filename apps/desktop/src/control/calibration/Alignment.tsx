import { useRef, type PointerEvent } from 'react'
import { quad, type Quad } from '@wallplay/contracts'
import { clamp } from '@wallplay/geometry'

export const cornerNames = ['Top left', 'Top right', 'Bottom right', 'Bottom left']
export function Alignment({ points, change }: { points: Quad; change(q: Quad, commit: boolean): void }) {
  const initial = useRef<Quad | null>(null)
  function move(e: PointerEvent<HTMLButtonElement>, i: number) {
    if (!initial.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return
    const rect = e.currentTarget.parentElement!.getBoundingClientRect()
    const next = structuredClone(points)
    next[i] = { x: clamp((e.clientX - rect.left) / rect.width, 0, 1),
      y: clamp((e.clientY - rect.top) / rect.height, 0, 1) }
    if (quad.safeParse(next).success) change(next, false)
  }
  return <div className="pins">
    {points.map(({x, y}, i) => <button key={i} className="pin" aria-label={cornerNames[i]}
      style={{ left: x*100+'%', top: y*100+'%' }}
      onPointerDown={e => { initial.current = points; e.currentTarget.setPointerCapture(e.pointerId) }}
      onPointerMove={e => move(e,i)}
      onPointerCancel={() => { if (initial.current) change(initial.current, false); initial.current = null }}
      onPointerUp={() => { if (initial.current) change(points, true); initial.current = null }}
      onKeyDown={e => {
        if (!e.key.startsWith('Arrow')) return
        e.preventDefault()
        e.stopPropagation()
        const next = structuredClone(points)
        const step = e.shiftKey ? 0.01 : 0.001
        const axis = ['ArrowUp', 'ArrowDown'].includes(e.key) ? 'y' : 'x'
        next[i][axis] = clamp(next[i][axis] + (['ArrowUp','ArrowLeft'].includes(e.key) ? -step : step), 0, 1)
        if (quad.safeParse(next).success) change(next, true)
      }}>{i+1}</button>)}
  </div>
}
