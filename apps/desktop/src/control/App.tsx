import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Download, Gamepad2, Grid3X3, Monitor, Pause, Play, Power,
  Redo2, Save, Scan, Undo2, X, Maximize, Crosshair, Info, Pencil, Terminal } from 'lucide-react'
import type { Point, Quad, WallObject } from '@wallplay/contracts'
import { copyObject, editWall } from './calibration/objects'
import { identityCorners } from '@wallplay/geometry'
import type { Setup, DisplayInfo } from '../bridge'
import { useHistory } from './calibration/history'
import { DrawingTools, editHint, useDrawing } from './calibration/DrawingTools'
import { Inspector, DisplayPanel } from './calibration/Inspector'
import { Alignment } from './calibration/Alignment'
import { Library } from './launcher/Library'
import { connect } from '../output/main'
import { drawPattern } from '../output/calibration-pattern'
import type { Entry } from '../output/catalog'
import { gameHost } from '../output/game-host'

const Sandbox = lazy(async () => ({ default: (await import('../sandbox/Sandbox')).Sandbox }))
const WallEditor = lazy(async () => ({ default: (await import('./calibration/WallEditor')).WallEditor }))

type Initial = { setup: Setup; displays: DisplayInfo[] }
export function App() {
  const [initial, set] = useState<Initial>()
  const [error, fail] = useState('')
  useEffect(() => {
    window.desktop.displays().then(async displays => {
      const display = displays.length === 1 ? displays[0] : displays[1]
      set({ displays, setup: await window.desktop.load(display.id) })
    }).catch(e => fail(String(e)))
  }, [])
  if (!initial) return <p className="loading">{error || 'Opening studio…'}</p>
  return <Studio {...initial} />
}

function Studio({ setup, displays }: Initial) {
  const history = useHistory(setup)
  const { current, commit } = history
  const { wall, profile } = current
  const [saved, markSaved] = useState(setup)
  const [saving, setSaving] = useState(false)
  const [status, notify] = useState('')
  const [sandbox, showSandbox] = useState(location.hash === '#sandbox')
  const [library, showLibrary] = useState(false)
  const [align, setAlign] = useState(false)
  const [draft, preview] = useState<Quad>()
  const [grid, setGrid] = useState(true)
  const [live, setLive] = useState(false)
  const drawing = useDrawing(wall, update)
  const { tool, setTool, vertices } = drawing
  const [aim, aimAt] = useState<Point>()
  const [moving, move] = useState<WallObject>()
  const [selected, select] = useState(wall.objects[0]?.id ?? '')
  const [playing, play] = useState('')
  const [paused, setPaused] = useState(false)
  const [renaming, rename] = useState(false)
  const host = useRef<ReturnType<typeof gameHost> | null>(null)
  const frame = useRef<HTMLCanvasElement>(null)
  const output = useRef<ReturnType<typeof connect> | null>(null)
  const [source] = useState(() => document.createElement('canvas'))
  const dirty = JSON.stringify(current) !== JSON.stringify(saved)
  const titleSplit = wall.name.lastIndexOf(' ') + 1
  const active = wall.objects.find(o => o.id === selected)
  const display = displays.find(d => d.id === profile.displayId)!
  const points = draft ?? profile.corners
  const ratio = align || playing ? display.width/display.height : wall.width/wall.height

  useEffect(() => {
    try { output.current = connect(frame.current!, source) }
    catch (e) { notify(String(e)) }
    const unsubscribe = window.desktop.onClosed(() => setLive(false))
    return () => { host.current?.dispose(); unsubscribe(); output.current?.dispose() }
  }, [source])
  useEffect(() => {
    if (playing) return
    if (source.width !== wall.width) source.width = wall.width
    if (source.height !== wall.height) source.height = wall.height
    const shown = live && moving ? editWall(wall, moving) ?? wall : wall
    const tracing = tool === 'polygon' && !align && !library && !sandbox
    drawPattern(source, shown, grid, tracing ? vertices : [], tracing && live ? aim : undefined)
    output.current?.draw(points)
  }, [wall, points, grid, playing, source, align, library, sandbox, tool, vertices, aim, live, moving])
  useEffect(() => {
    if (!dirty) return
    function confirmClose(e: BeforeUnloadEvent) {
      if (!window.confirm('Close Wallplay and discard your unsaved layout changes?')) {
        e.preventDefault()
        e.returnValue = false
      }
    }
    window.addEventListener('beforeunload', confirmClose)
    return () => window.removeEventListener('beforeunload', confirmClose)
  }, [dirty])
  function error(e: unknown) { notify(String(e)) }
  async function save() {
    setSaving(true)
    try { await window.desktop.save(current); markSaved(current); notify('Wall and alignment saved') }
    catch (e) { error(e) }
    finally { setSaving(false) }
  }
  async function switchDisplay(id: string) {
    try {
      if (JSON.stringify(saved.profile) !== JSON.stringify(profile) &&
        !confirm('Discard unsaved corner changes on this display?')) return
      const { profile: next } = await window.desktop.load(id)
      history.reset({ wall, profile: next })
      markSaved({ ...saved, profile: next })
    } catch (e) { error(e) }
  }
  async function toggleOutput() {
    try { await window.desktop.output(live ? null : display.id); setLive(!live) }
    catch (e) { error(e) }
  }
  function update(o: WallObject) {
    const next = editWall(wall, o)
    if (!next) { notify('Limit of 256 objects reached'); return }
    commit({ ...current, wall: next })
    select(o.id)
    setTool('select')
  }
  function remove() {
    if (!active) return
    const objects = wall.objects.filter(o => o.id !== active.id)
    commit({ ...current, wall: { ...wall, objects } })
    select(objects.at(-1)?.id ?? '')
  }
  function duplicate() {
    if (active) update(copyObject(active))
  }
  function changeCorners(corners: Quad, done: boolean) {
    preview(done ? undefined : corners)
    if (done) commit({ wall, profile: { ...profile, corners } })
  }
  function stop() {
    host.current?.dispose()
    host.current = null
    play('')
    showLibrary(true)
    setPaused(false)
  }
  async function launch(entry: Entry, players: number, volume: number) {
    try {
      const module = await entry.load()
      host.current?.dispose()
      source.width = wall.width
      source.height = wall.height
      host.current = gameHost(module, entry.manifest.id, wall, players, volume, source,
        () => output.current?.draw(profile.corners), message => { stop(); notify(message) })
      play(entry.manifest.title)
      showLibrary(false)
    } catch (e) { stop(); error(e) }
  }
  function pause() { host.current?.setPaused(!paused); setPaused(!paused) }

  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if ((e.target as HTMLElement)?.closest('input, select')) return
      if (playing) {
        if (e.key === 'Escape' && !e.repeat) pause()
        return
      }
      if (library || sandbox) return
      if (!align && drawing.key(e)) return
      const cmd = e.ctrlKey || e.metaKey
      const k = e.key.toLowerCase()
      if (cmd && k === 's') { e.preventDefault(); if (!saving) void save() }
      else if (cmd && (k === 'y' || (k === 'z' && e.shiftKey))) history.redo()
      else if (cmd && k === 'z') history.undo()
      else if (k === 'escape') { setTool('select'); select('') }
      else if (!align) {
        if (cmd && k === 'd') { e.preventDefault(); duplicate() }
        else if (k === 'delete' || k === 'backspace') remove()
        else if (k === 'v') setTool('select')
        else if (k === 'r' && !cmd) setTool('rectangle')
        else if (k === 'c' && !cmd) setTool('circle')
        else if (active && k.startsWith('arrow')) {
          const n = e.shiftKey ? 10 : 1
          update({ ...active, x: active.x + (k === 'arrowright' ? n : k === 'arrowleft' ? -n : 0),
            y: active.y + (k === 'arrowdown' ? n : k === 'arrowup' ? -n : 0) })
        }
      }
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  })
  return <main>
    <nav>
      <div className="brand"><i aria-hidden="true" />Wallplay</div>
      {!playing && <div className="tabs">
        <button aria-pressed={!sandbox && !library} onClick={() => { showSandbox(false); showLibrary(false) }}><Scan />Calibration</button>
        <button aria-pressed={!sandbox && library} onClick={() => { showSandbox(false); showLibrary(true) }}><Gamepad2 />Library</button>
        <button aria-pressed={sandbox} onClick={() => showSandbox(!sandbox)}><Terminal />Sandbox</button>
      </div>}
      <div className="spacer" />
      {sandbox && <>
        <span className="dev-mode"><Terminal />{live ? 'Studio output unchanged' : 'Developer mode'}</span>
        <button className="secondary" onClick={() => showSandbox(false)}><X />Exit sandbox</button>
      </>}
      {!sandbox && <button aria-label={live ? 'Stop output' : 'Open output'} className={'secondary '+(live ? 'live' : '')} onClick={toggleOutput} title={display.name}>
        {live ? <Power /> : <Monitor />}{live ? 'Stop output' : 'Open output'}</button>}
      {!sandbox && !library && !playing && <button aria-label={saving ? 'Saving…' : 'Save layout'} className="primary" onClick={save} disabled={saving || vertices.length > 0} title={vertices.length ? 'Finish the outline before saving' : 'Ctrl + S'}>
        <Save />{saving ? 'Saving…' : 'Save layout'}</button>}
    </nav>
    {sandbox && <Suspense fallback={<p className="loading">Opening sandbox…</p>}><Sandbox studio={wall} /></Suspense>}
    {!sandbox && library && <Library back={() => showLibrary(false)} start={launch} />}
    <div className="studio" hidden={library || sandbox}>
      {playing ? <header><h1>{playing}</h1><div className="spacer" />
        <button aria-label={paused ? 'Resume' : 'Pause'} onClick={pause}>{paused ? <Play/> : <Pause/>}{paused ? 'Resume' : 'Pause'}</button>
        <button aria-label="Exit game" onClick={stop}><X />Exit game</button></header> :
      <header>
        {renaming ? <input aria-label="Wall name" autoFocus defaultValue={wall.name} maxLength={60}
          onBlur={e => {
            const name = e.target.value.trim()
            if (name) commit({ ...current, wall: { ...wall, name } })
            rename(false)
          }}
          onKeyDown={e => {
            if (e.key === 'Escape') e.currentTarget.value = wall.name
            if (['Escape','Enter'].includes(e.key)) e.currentTarget.blur()
          }} /> : <button className="title" onClick={() => rename(true)} title="Rename wall">
          <h1>{titleSplit ? <>{wall.name.slice(0, titleSplit)}<span>{wall.name.slice(titleSplit)}</span></> : wall.name}</h1><Pencil /></button>}
        {dirty && <span className="state">Unsaved changes</span>}
        <div className="spacer" />
        <div className="switch">
          <button aria-label="Map objects" aria-pressed={!align} onClick={() => setAlign(false)}><Crosshair />Map objects</button>
          <button aria-label="Align output" aria-pressed={align} onClick={() => { setTool('select'); setAlign(true) }}><Maximize />Align output</button>
        </div>
      </header>}
      <div className="workspace">
        <section className="surface">
          {!playing && <div className="bar">
            {!align && <DrawingTools drawing={drawing} />}
            {align && <span>Projection preview</span>}
            <div className="spacer" />
            {tool !== 'polygon' && <>
              <button title="Undo (Ctrl + Z)" aria-label="Undo" disabled={!history.canUndo} onClick={history.undo}><Undo2 /></button>
              <button title="Redo (Ctrl + Y)" aria-label="Redo" disabled={!history.canRedo} onClick={history.redo}><Redo2 /></button>
              <em />
            </>}
            <button aria-pressed={grid} onClick={() => setGrid(!grid)} title="Toggle grid"><Grid3X3 />Grid</button>
          </div>}
          <div className="stage">
            <div className={'bounds' + (!align && !playing ? ' mapping' : '')} style={{ aspectRatio: String(ratio), width: 'min(100cqw, '+(ratio*100)+'cqh)' }}>
              <canvas data-testid="projection" hidden={!align && !playing} width={wall.width} height={wall.height} ref={frame} />
              {!playing && (align ? <Alignment points={points} change={changeCorners} /> :
                <Suspense fallback={null}><WallEditor wall={wall} selected={selected} select={select} drawing={drawing}
                  grid={grid} commit={update} notify={notify} aimAt={live ? aimAt : undefined}
                  preview={live ? move : undefined} /></Suspense>)}
            </div>
          </div>
          {!playing && <footer><Info />
            {align ? 'Drag a corner to match the projected area.' : tool === 'polygon' ? drawing.hint :
              active?.kind === 'polygon' && tool === 'select' ? editHint :
              tool === 'select' ? 'Drag to move · Use corner handles to resize' : 'Click and drag on the wall to draw a '+tool+'.'}
            <div className="spacer"/><code>{align ? display.width+' × '+display.height : wall.width+' × '+wall.height}</code>
          </footer>}
        </section>
        {!playing && (align ? <DisplayPanel points={points} displays={displays} display={display}
          switchDisplay={switchDisplay} live={live} reset={() => changeCorners(identityCorners(), true)} /> :
          <Inspector wall={wall} tracing={tool === 'polygon'} active={active} select={select} change={update} remove={remove} duplicate={duplicate} />)}
      </div>
      {!playing && <div className="bottom"><i className={live ? 'on' : ''} />
        {live ? 'Output active' : 'Preview only'} <span>·</span> {display.name}
        <div className="spacer" />
        <button disabled={vertices.length > 0} onClick={() => window.desktop.exportWall(wall).then(ok => ok && notify('Layout exported')).catch(error)}>
          <Download />Export JSON</button></div>}
    </div>
    {status && !sandbox && <button className="toast" role="status" onClick={() => notify('')}>{status}<X /></button>}
  </main>
}
