import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { Stage, Layer, Rect, Circle, Group, Line, Text } from 'react-konva'
import type { Wall, WallObject, Point } from '@wallplay/contracts'
import { clamp, fitObject } from '@wallplay/geometry'

export type Tool = 'select' | WallObject['kind']
type Drag = { start: Point; original: WallObject; anchor?: Point; creating: boolean }
type Props = {
  wall: Wall; selected: string; grid: boolean; tool: Tool; overlay?: boolean
  preview?(object?: WallObject): void
  select(id: string): void; commit(object: WallObject): void
}
const corners = (o: WallObject) => [
  { x: o.x, y: o.y }, { x: o.x + o.width, y: o.y },
  { x: o.x + o.width, y: o.y + o.height }, { x: o.x, y: o.y + o.height },
]
function contains(p: Point, o: WallObject) {
  if (o.kind === 'circle') return Math.hypot(p.x-o.x-o.width/2, p.y-o.y-o.width/2) <= o.width/2
  return p.x >= o.x && p.x <= o.x+o.width && p.y >= o.y && p.y <= o.y+o.height
}

export function WallEditor({ wall, selected, grid, tool, select, commit, overlay, preview }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const [width, setWidth] = useState(0)
  const [draft, renderDraft] = useState<WallObject>()
  function setDraft(object?: WallObject) {
    renderDraft(object)
    preview?.(object)
  }
  const [cursor, setCursor] = useState('default')
  const scale = width / wall.width
  const height = wall.height * scale
  const current = wall.objects.find(o => o.id === selected)
  const objects = draft && !wall.objects.some(o => o.id === draft.id) ? [...wall.objects, draft] :
    wall.objects.map(o => draft?.id === o.id ? draft : o)

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(container.current!)
    return () => observer.disconnect()
  }, [])

  function point(event: PointerEvent): Point {
    const box = container.current!.getBoundingClientRect()
    return { x: clamp((event.clientX-box.left)/scale, 0, wall.width),
      y: clamp((event.clientY-box.top)/scale, 0, wall.height) }
  }
  function hit(p: Point) {
    const corner = current ? corners(current).findIndex(c => Math.hypot(p.x-c.x, p.y-c.y) * scale < 10) : -1
    const object = corner !== -1 ? current : wall.objects.findLast(o => contains(p, o))
    return { object, corner }
  }
  function start(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || !e.isPrimary || !scale) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = point(e)
    if (tool !== 'select') {
      const n = wall.objects.filter(o => o.kind === tool).length + 1
      const original = fitObject({ id: crypto.randomUUID(), name: (tool === 'circle' ? 'Circle ' : 'Rectangle ') + n,
        x: p.x-100, y: p.y-100, width: 200, height: 200, kind: tool }, wall)
      drag.current = { original, start: p, anchor: p, creating: true }
      setDraft(original)
      return
    }
    const { object, corner } = hit(p)
    select(object?.id ?? '')
    if (object) drag.current = { start: p, original: object, creating: false,
      anchor: corner < 0 ? undefined : corners(object)[(corner + 2) % 4] }
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    if (!scale || !e.isPrimary) return
    const p = point(e)
    if (!drag.current) {
      const { object, corner } = hit(p)
      setCursor(corner >= 0 ? (corner % 2 ? 'nesw-resize' : 'nwse-resize') : object ? 'move' : 'default')
      return
    }
    const { original: o, start, anchor: a, creating } = drag.current
    if (!a) {
      setDraft(fitObject({ ...o, x: o.x + p.x - start.x, y: o.y + p.y - start.y }, wall))
      return
    }
    if (creating && Math.hypot(p.x-a.x, p.y-a.y) * scale < 4) return
    let w = Math.max(5, Math.abs(p.x-a.x)), h = Math.max(5, Math.abs(p.y-a.y))
    if (o.kind === 'circle') w = h = Math.min(w, h)
    setDraft(fitObject({ ...o, width: w, height: h,
      x: p.x < a.x ? a.x-w : a.x, y: p.y < a.y ? a.y-h : a.y }, wall))
  }
  function end(cancel: boolean) {
    if (!cancel && drag.current && draft) commit(draft)
    drag.current = null
    setDraft(undefined)
  }
  return <div className="editor" data-testid="wall" ref={container}
    style={{ cursor: tool === 'select' ? cursor : 'crosshair' }}
    onPointerDown={start} onPointerMove={move} onPointerUp={() => end(false)} onPointerCancel={() => end(true)}>
    {width > 0 && <Stage width={width} height={height} listening={false}>
      <Layer listening={false}>
        {grid && Array.from({ length: 17 }, (_, i) =>
          <Line key={'x'+i} points={[i*100*scale, 0, i*100*scale, height]} stroke="#292929" />)}
        {grid && Array.from({ length: 10 }, (_, i) =>
          <Line key={'y'+i} points={[0, i*100*scale, width, i*100*scale]} stroke="#292929" />)}
        {grid && Array.from({ length: 16 }, (_, i) => Array.from({ length: 9 }, (_, j) =>
          <Circle key={i+'-'+j} x={i*100*scale} y={j*100*scale} radius={1.1} fill="#606060" />))}
        {objects.map((o, i) => {
          const active = (draft?.id ?? selected) === o.id
          if (overlay && !active) return null
          const color = active ? '#ffffff' : '#b0b0b0'
          const tag = String(i+1).padStart(2, '0') + '  ' + o.name.toUpperCase()
          const x = scale*o.x, y = scale*o.y, w = scale*o.width, h = scale*o.height
          const circle = o.kind === 'circle'
          const paint = { fill: active ? '#ffffff20' : '#ffffff0a', stroke: color, strokeWidth: active ? 2 : 1.5 }
          const labelWidth = Math.min(width, tag.length * 7.25 + 16)
          const labelX = clamp(circle ? x + (w-labelWidth)/2 : x, 1, width - labelWidth) - x
          return <Group key={o.id} x={x} y={y}>
            {circle ? <Circle x={w/2} y={h/2} radius={w/2} {...paint} /> : <Rect width={w} height={h} {...paint} />}
            {!overlay && <Group clipFunc={ctx => {
              if (circle) ctx.arc(w/2, h/2, w/2, 0, Math.PI*2)
              else ctx.rect(0, 0, w, h)
            }}>
              {Array.from({ length: Math.ceil((w+h)/9) }, (_, j) =>
                <Line key={j} points={[j*9,0,j*9-h,h]} stroke={color} opacity={active ? 0.27 : 0.14} />)}
            </Group>}
            {(w > 32 || active) && <Group x={labelX} y={y >= 30 ? -29 : 9}>
              <Rect width={labelWidth} height={19} fill={active ? '#fafafa' : '#111111'} />
              <Text x={6} y={3} text={tag} width={labelWidth-10} wrap="none" ellipsis
                fill={active ? '#060606' : '#ccc'} fontSize={12} fontFamily="Consolas, monospace" />
            </Group>}
            {active && <>
              {circle && <Rect width={w} height={h} stroke={color} opacity={0.65} dash={[4,4]} />}
              {corners(o).map((p, j) => <Rect key={j} x={p.x*scale-x-4} y={p.y*scale-y-4}
                width={8} height={8} fill="#ffffff" stroke="#080808" />)}
            </>}
          </Group>
        })}
      </Layer>
    </Stage>}
  </div>
}
