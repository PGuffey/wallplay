import { Circle, Square, Pentagon, Copy, Trash2, RotateCcw } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import type { Wall, WallObject, Quad } from '@wallplay/contracts'
import type { DisplayInfo } from '../../bridge'
import { cornerNames } from './Alignment'

function Field({ label, value, update }: { label: string; value: string | number; update(value: string): void }) {
  const [draft, edit] = useState<string>()
  return <label className="field"><span>{label}</span>
    <input value={draft ?? value} maxLength={60} aria-label={label}
      inputMode={typeof value === 'number' ? 'numeric' : 'text'}
      onChange={e => edit(e.target.value)}
      onBlur={e => {
        const next = e.target.value.trim()
        if (next && (typeof value === 'string' || Number.isFinite(+next))) update(next)
        edit(undefined)
      }}
      onKeyDown={e => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') { e.currentTarget.value = String(value); e.currentTarget.blur() }
      }} />
  </label>
}

type Props = {
  children?: ReactNode; tracing: boolean
  wall: Wall; active?: WallObject; select(key: string): void
  change(o: WallObject): void; remove(): void; duplicate(): void
}

export function Inspector({ wall, active, select, change, remove, duplicate, children, tracing }: Props) {
  return <aside>
    {children}
    <div className="objects">
      <h3>Objects <small>{String(wall.objects.length).padStart(2, '0')}</small></h3>
      <div className="list">
        {wall.objects.map((o, i) => {
          const Icon = o.kind === 'polygon' ? Pentagon : o.kind === 'circle' ? Circle : Square
          return <button key={o.id} className={!tracing && active?.id === o.id ? 'selected' : ''} disabled={tracing} onClick={() => select(o.id)}>
            <code aria-hidden="true">{String(i + 1).padStart(2, '0')}</code><Icon /><span>{o.name}</span>
            <code>{o.kind === 'polygon' ? o.points.length + ' pts' : o.kind === 'circle' ? 'Ø ' + o.width : o.width+' × '+o.height}</code></button>
        })}
        {!wall.objects.length && <p>Choose a shape above the wall to add an object.</p>}
      </div>
    </div>
    {tracing ? <section className="inspector">
      <h3>Trace outline</h3>
      <p>Click each corner, then click the first point or press Enter to close the shape.</p>
      <p>Hold Shift for horizontal or vertical edges. Backspace removes the last point.</p>
    </section> : <section className="inspector">
      <h3>Properties
        {active && <><button title="Duplicate object" aria-label="Duplicate object" onClick={duplicate}><Copy /></button>
          <button className="delete" title="Delete object" aria-label="Delete object" onClick={remove}><Trash2 /></button></>}
      </h3>
      {active ? <div key={active.id}>
        <Field label="Name" value={active.name} update={name => change({ ...active, name })} />
        <div className="numbers">
          <Field label="X" value={active.x} update={x => change({ ...active, x: +x })} />
          <Field label="Y" value={active.y} update={y => change({ ...active, y: +y })} />
          <Field label={active.kind === 'circle' ? 'Diameter' : 'Width'} value={active.width}
            update={w => change({ ...active, width: +w })} />
          {active.kind !== 'circle' && <Field label="Height" value={active.height}
            update={h => change({ ...active, height: +h })} />}
        </div>
      </div> : <p>Select a wall object to adjust its position and size.</p>}
    </section>}
  </aside>
}

type AlignProps = {
  displays: DisplayInfo[]; display: DisplayInfo; live: boolean; points: Quad
  switchDisplay(id: string): void; reset(): void
}
export function DisplayPanel({displays, display, live, points, switchDisplay, reset}: AlignProps) {
  return <aside className="display">
    <h3>Target display</h3>
    <select aria-label="Target display" disabled={live} value={display.id}
      onChange={e => switchDisplay(e.target.value)}>
      {displays.map(d => <option key={d.id} value={d.id}>{d.name} · {d.width} × {d.height}</option>)}
    </select>
    <p>{live ? 'Stop output to change the display.' : 'Open output to see the test pattern. Press Esc on the display to close it.'}</p>
    <h3>Corner positions</h3>
    {points.map((p,i) => <div className="coordinate" key={i}>
      <b>{i+1}</b>{cornerNames[i]}
      <code>{Math.round(p.x*display.width)}, {Math.round(p.y*display.height)}</code>
    </div>)}
    <button className="secondary" onClick={reset}><RotateCcw /> Reset alignment</button>
  </aside>
}
