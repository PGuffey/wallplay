import { useEffect, useState } from 'react'
import { Check, RotateCcw, Save, Trash2, X } from 'lucide-react'
import type { Wall } from '@wallplay/contracts'

export const course: Wall = {
  version: 1, id: 'arcade', name: 'Obstacle course', width: 1600, height: 900,
  objects: [
    { id: 'left', kind: 'rectangle', name: 'Left shelf', x: 150, y: 276, width: 326, height: 56 },
    { id: 'clock', kind: 'circle', name: 'Clock', x: 678, y: 132, width: 244, height: 244 },
    { id: 'right', kind: 'rectangle', name: 'Right shelf', x: 1124, y: 276, width: 326, height: 56 },
    { id: 'post', kind: 'circle', name: 'Left bumper', x: 416, y: 500, width: 140, height: 140 },
    { id: 'post2', kind: 'circle', name: 'Right bumper', x: 1044, y: 500, width: 140, height: 140 },
  ],
}
const empty: Wall = { ...course, id: 'empty', name: 'Empty wall', objects: [] }
const shelf: Wall = { ...course, id: 'fixture', name: 'Shelf and clock', width: 800, height: 600,
  objects: [
    { id: 'clock', name: 'Clock', kind: 'circle', x: 100, y: 100, width: 200, height: 200 },
    { id: 'shelf', name: 'Shelf', kind: 'rectangle', x: 400, y: 500, width: 400, height: 50 },
  ],
}

type Props = { tracing: boolean; studio: Wall; wall: Wall; choose(wall: Wall): void }

export function Layouts({ studio, wall, choose, tracing }: Props) {
  const [saved, setSaved] = useState<Wall[]>([])
  const [mode, setMode] = useState<'save' | 'delete'>()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const presets = [course, { ...studio, id: 'copy', name: 'Studio copy' }, empty, shelf]
  const layouts = [...presets, ...saved]
  const original = layouts.find(w => w.id === wall.id)!
  const custom = saved.some(w => w.id === wall.id)
  const changed = JSON.stringify(wall) !== JSON.stringify(original)
  const duplicate = layouts.some(w => (!custom || w.id !== wall.id) &&
    w.name.toLowerCase() === name.trim().toLowerCase())

  useEffect(() => {
    window.desktop.sandboxLayouts().then(items => {
      setSaved(items)
      setBusy(false)
    }).catch(e => setError(String(e)))
  }, [])
  async function submit() {
    const replacing = custom && name.trim() === original.name
    const next = { ...wall, id: replacing ? wall.id : crypto.randomUUID(), name: name.trim() }
    const items = mode === 'delete' ? saved.filter(w => w.id !== wall.id) : replacing ?
      saved.map(w => w.id === wall.id ? next : w) : [...saved, next]
    if (items.length > 50) { setError('Delete a saved layout before adding another.'); return }
    setBusy(true)
    try {
      await window.desktop.saveSandbox(items)
      setSaved(items)
      choose(mode === 'delete' ? course : next)
      setMode(undefined)
      setError('')
    } catch (e) { setError(String(e)) }
    finally { setBusy(false) }
  }
  return <section className="test-layout">
    <h3>Test layout {changed && <small>Edited</small>}</h3>
    <div className="layout-picker">
      <select aria-label="Test layout" value={wall.id} disabled={tracing || !!mode || busy && !error}
        onChange={e => { choose(layouts.find(w => w.id === e.target.value)!); e.currentTarget.blur() }}>
        <optgroup label="Presets">{presets.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}</optgroup>
        {saved.length > 0 && <optgroup label="Saved layouts">
          {saved.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
        </optgroup>}
      </select>
      <button aria-label="Reset test layout" title="Reset to saved layout" disabled={tracing || !changed || !!mode}
        onClick={() => choose(original)}><RotateCcw /></button>
      <button aria-label="Save test layout" title="Save test layout" disabled={tracing || busy || !!mode}
        onClick={() => { setName(custom ? wall.name : ''); setMode('save') }}><Save /></button>
      {custom && <button aria-label="Delete test layout" title="Delete test layout" disabled={tracing || busy || !!mode}
        onClick={() => setMode('delete')}><Trash2 /></button>}
    </div>
    {mode && <form onSubmit={e => { e.preventDefault(); void submit() }}>
      {mode === 'save' ? <input autoFocus aria-label="Layout name" placeholder="Layout name" required
        maxLength={60} value={name} onChange={e => setName(e.target.value)}
        onKeyDown={e => { if (e.key === 'Escape' && !busy) setMode(undefined) }}/> : <p>Delete this layout?</p>}
      <button className="primary" disabled={tracing || busy || (mode === 'save' &&
        (!name.trim() || duplicate))}>
        <Check />{mode === 'delete' ? 'Delete' : custom && name.trim() === original.name ? 'Update' : 'Save'}</button>
      <button type="button" aria-label="Cancel" disabled={busy} onClick={() => {setMode(undefined); setError('')}}><X /></button>
    </form>}
    {mode === 'save' && duplicate &&
      <p>Choose a unique name.</p>}
    {error && <p role="alert">{error}</p>}
  </section>
}
