import { useLayoutEffect, useRef, useState, type PointerEvent, type MouseEvent } from 'react'
import { Stage, Layer, Rect, Circle, Group, Line, Text } from 'react-konva'
import type { Wall, WallObject, Point } from '@wallplay/contracts'
import { clamp, fitObject, makePolygon, pointInPolygon, polygonVertices } from '@wallplay/geometry'
import type { Drawing } from './DrawingTools'
import { distance, insertOnEdge, nearestHandle, Outline } from './Outline'

type Drag = {
  start: Point; original: WallObject; anchor?: Point; creating: boolean
  vertex?: number; invalid?: boolean
}
type Props = {
  wall: Wall; selected: string; grid: boolean; drawing: Drawing; overlay?: boolean
  preview?(object?: WallObject): void
  aimAt?(p?: Point): void
  notify(message: string): void
  select(id: string): void; commit(object: WallObject): void
}
const handles = (o: WallObject) => o.kind === 'polygon' ? polygonVertices(o) : [
  { x: o.x, y: o.y }, { x: o.x + o.width, y: o.y },
  { x: o.x + o.width, y: o.y + o.height }, { x: o.x, y: o.y + o.height },
]
function contains(p: Point, o: WallObject) {
  if (o.kind === 'circle') return Math.hypot(p.x-o.x-o.width/2, p.y-o.y-o.width/2) <= o.width/2
  if (o.kind === 'polygon') return pointInPolygon(p, polygonVertices(o))
  return p.x >= o.x && p.x <= o.x+o.width && p.y >= o.y && p.y <= o.y+o.height
}
const invalidOutline = 'Keep at least three corners and avoid crossing edges.'

export function WallEditor({ wall, selected, grid, drawing, select, commit, overlay, preview, aimAt, notify }: Props) {
  const { tool, vertices } = drawing
  const [aim, setAim] = useState<Point>()
  function showAim(p?: Point) { setAim(p); aimAt?.(p) }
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

  function point(event: MouseEvent): Point {
    const box = container.current!.getBoundingClientRect()
    return { x: clamp((event.clientX-box.left)/scale, 0, wall.width),
      y: clamp((event.clientY-box.top)/scale, 0, wall.height) }
  }
  function target(e: PointerEvent, p: Point) {
    const last = vertices.at(-1)
    if (e.shiftKey && last) {
      if (Math.abs(p.x-last.x) > Math.abs(p.y-last.y)) p.y = last.y
      else p.x = last.x
    }
    return { x: Math.round(p.x), y: Math.round(p.y) }
  }
  function hit(p: Point) {
    const corner = current ? nearestHandle(p, handles(current), scale) : -1
    const onEdge = current?.kind === 'polygon' && insertOnEdge(p, handles(current), scale)
    const object = corner !== -1 || onEdge ? current : wall.objects.findLast(o => contains(p, o))
    return { object, corner }
  }
  function start(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || !e.isPrimary || !scale) return
    const p = point(e)
    if (tool === 'polygon') {
      if (vertices.length >= 3 && distance(vertices[0], p)*scale <= 10) drawing.finish()
      else {
        const next = target(e, p)
        showAim(next)
        drawing.add(next)
      }
      return
    }
    e.currentTarget.setPointerCapture(e.pointerId)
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
      vertex: object.kind === 'polygon' && corner >= 0 ? corner : undefined,
      anchor: corner < 0 || object.kind === 'polygon' ? undefined : handles(object)[(corner + 2) % 4] }
  }
  function editEdge(e: MouseEvent, remove: boolean) {
    if (tool !== 'select' || current?.kind !== 'polygon' || !scale) return
    const p = point(e), points = polygonVertices(current)
    const index = nearestHandle(p, points, scale)
    if (remove !== (index >= 0)) return
    const next = remove ? points.toSpliced(index, 1) : insertOnEdge(p, points, scale)
    if (!next) return
    e.preventDefault()
    const changed = makePolygon(current.id, current.name, next)
    if (changed) commit(changed)
    else notify(invalidOutline)
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    if (!scale || !e.isPrimary) return
    const p = point(e)
    if (tool === 'polygon') {
      showAim(vertices.length >= 3 && distance(vertices[0], p)*scale <= 10 ? vertices[0] : target(e, p))
      return
    }
    if (!drag.current) {
      const { object, corner } = hit(p)
      if (corner >= 0 && object?.kind === 'polygon') setCursor('grab')
      else setCursor(corner >= 0 ? (corner % 2 ? 'nesw-resize' : 'nwse-resize') : object ? 'move' : 'default')
      return
    }
    const { original: o, start, anchor: a, creating, vertex } = drag.current
    if (vertex !== undefined && o.kind === 'polygon') {
      const points = polygonVertices(o)
      points[vertex] = { x: Math.round(p.x), y: Math.round(p.y) }
      const next = makePolygon(o.id, o.name, points)
      drag.current.invalid = !next
      setCursor(next ? 'grabbing' : 'not-allowed')
      setDraft(next)
      return
    }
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
    if (!drag.current) return
    if (!cancel && drag.current.invalid) notify(invalidOutline)
    else if (!cancel && draft) commit(draft)
    setCursor('default')
    drag.current = null
    setDraft(undefined)
  }
  return <div className="editor" data-testid="wall" ref={container}
    style={{ cursor: tool === 'select' ? cursor : 'crosshair' }}
    onDoubleClick={e => tool === 'polygon' ? drawing.finish() : editEdge(e, false)}
    onContextMenu={e => editEdge(e, true)}
    onPointerLeave={() => { if (tool === 'polygon') showAim(undefined) }}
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
          const active = tool !== 'polygon' && (draft?.id ?? selected) === o.id
          if (overlay && !active) return null
          const color = active ? '#ffffff' : '#b0b0b0'
          const tag = String(i+1).padStart(2, '0') + '  ' + o.name.toUpperCase()
          const x = scale*o.x, y = scale*o.y, w = scale*o.width, h = scale*o.height
          const circle = o.kind === 'circle'
          const line = o.kind === 'polygon' ? o.points.flatMap(p => [p.x*w, p.y*h]) : undefined
          const paint = { fill: active ? '#ffffff20' : '#ffffff0a', stroke: color, strokeWidth: active ? 2 : 1.5 }
          const labelWidth = Math.min(width, tag.length * 7.25 + 16)
          const labelX = clamp(circle ? x + (w-labelWidth)/2 : x, 1, width - labelWidth) - x
          return <Group key={o.id} x={x} y={y}>
            {line ? <Line points={line} closed {...paint} /> : circle ? <Circle x={w/2} y={h/2} radius={w/2} {...paint} /> : <Rect width={w} height={h} {...paint} />}
            {!overlay && <Group clipFunc={ctx => {
              if (line) {
                ctx.moveTo(line[0],line[1])
                for (let j = 2; j < line.length; j += 2) ctx.lineTo(line[j],line[j+1])
                ctx.closePath()
              } else if (circle) ctx.arc(w/2, h/2, w/2, 0, Math.PI*2)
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
              {handles(o).map((p, j) => <Rect key={j} x={p.x*scale-x-4} y={p.y*scale-y-4}
                width={8} height={8} fill="#ffffff" stroke="#080808" />)}
            </>}
          </Group>
        })}
        {tool === 'polygon' && <Outline points={vertices} aim={aim} scale={scale} />}
      </Layer>
    </Stage>}
  </div>
}
