import { useState } from 'react'
import { Check, Circle, MousePointer2, Pentagon, Redo2, Square, Undo2, X } from 'lucide-react'
import { maxPolygonPoints, type Point, type Wall, type WallObject } from '@wallplay/contracts'
import { makePolygon } from '@wallplay/geometry'
import { useHistory } from './history'

type Tool = 'select' | WallObject['kind']

// Drawing points has its own undo stack. A closed outline is one edit in wall history.
export function useDrawing(wall: Wall, commit: (o: WallObject) => void) {
  const [tool, choose] = useState<Tool>('select')
  const trace = useHistory<Point[]>([], maxPolygonPoints)
  const vertices = trace.current
  const [issue, warn] = useState('')
  function setTool(next: Tool) {
    choose(next)
    warn('')
    if (tool === 'polygon' || next === 'polygon') trace.reset([])
  }
  function add(p: Point) {
    if (vertices.length >= maxPolygonPoints) {
      warn('Point limit reached. Finish the outline or undo a point.')
      return
    }
    if (vertices.some(q => q.x === p.x && q.y === p.y)) return
    warn('')
    trace.commit([...vertices, p])
  }
  function finish() {
    if (vertices.length < 3) { warn('Place at least three corners.'); return }
    const number = wall.objects.filter(o => o.kind === 'polygon').length + 1
    const result = makePolygon(crypto.randomUUID(), 'Polygon ' + number, vertices)
    if (result) commit(result)
    else warn('Edges must enclose an area without crossing. Undo a point to adjust.')
  }
  function undo() { warn(''); trace.undo() }
  function redo() { warn(''); trace.redo() }
  function key(e: KeyboardEvent) {
    const k = e.key.toLowerCase()
    const cmd = e.ctrlKey || e.metaKey
    if (tool !== 'polygon') {
      if (k !== 'p' || cmd || e.altKey) return false
      setTool('polygon')
    } else {
      if (k === 'escape') setTool('select')
      else if (k === 'enter' && !e.repeat) finish()
      else if (cmd && (k === 'y' || (k === 'z' && e.shiftKey))) redo()
      else if (k === 'backspace' || k === 'delete' || (cmd && k === 'z')) undo()
      else if (!(cmd && (k === 's' || k === 'd'))) return true
    }
    e.preventDefault()
    return true
  }
  const hint = issue || (vertices.length < 3 ? 'Click each corner · Shift for straight edges · Esc cancels' :
    'Click the first point or press Enter to finish · Backspace undoes')
  return { tool, setTool, vertices, add, finish, undo, redo, key, hint,
    canUndo: trace.canUndo, canRedo: trace.canRedo }
}

export const editHint = 'Drag a point · Double-click an edge to add · Right-click a point to remove'
export type Drawing = ReturnType<typeof useDrawing>

export function DrawingTools({ drawing }: { drawing: Drawing }) {
  const { tool, setTool, vertices } = drawing
  if (tool === 'polygon') return <>
    <span className="point-count" aria-live="polite"><Pentagon />{vertices.length} {vertices.length === 1 ? 'point' : 'points'}</span>
    <button aria-label="Undo point" title="Undo point (Backspace)" disabled={!drawing.canUndo} onClick={drawing.undo}><Undo2 /></button>
    <button aria-label="Redo point" title="Redo point (Ctrl + Y)" disabled={!drawing.canRedo} onClick={drawing.redo}><Redo2 /></button>
    <button title="Cancel outline (Esc)" onClick={() => setTool('select')}><X />Cancel</button>
    <button title="Close outline (Enter)" className="primary" disabled={vertices.length < 3}
      onClick={drawing.finish}><Check />Finish</button>
  </>
  return <>
    <button aria-label="Select" aria-pressed={tool === 'select'} onClick={() => setTool('select')} title="Select or move"><MousePointer2 /></button>
    <button aria-pressed={tool === 'rectangle'} onClick={() => setTool('rectangle')} title="Draw rectangle"><Square />Rectangle</button>
    <button aria-pressed={tool === 'circle'} onClick={() => setTool('circle')} title="Draw circle"><Circle />Circle</button>
    <button onClick={() => setTool('polygon')} title="Trace an outline (P)"><Pentagon />Polygon</button>
  </>
}
