import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, Circle, Monitor, MousePointer2, Pause, Play, Redo2, RotateCcw,
  ScanLine, Square, StepForward, Undo2, X } from 'lucide-react'
import type { Wall, WallObject } from '@wallplay/contracts'
import { copyObject, editWall } from '../control/calibration/objects'
import { library, type Entry } from '../output/catalog'
import type { FrameMetrics } from '../output/game-host'
import { Inspector } from '../control/calibration/Inspector'
import { WallEditor, type Tool } from '../control/calibration/WallEditor'
import { useHistory } from '../control/calibration/history'
import { course, Layouts } from './Layouts'
import { createPreview, sessionSaves, viewport, type Features } from './preview'
import './sandbox.css'

type Selection = {
  manifest: Pick<Entry['manifest'], 'id' | 'title' | 'minPlayers' | 'maxPlayers'>
  load: Entry['load']
}
// The empty key is reserved for the demo. Every real game has a nonempty catalog ID.
const demo: Selection = {
  manifest: { id: '', title: 'Ricochet', minPlayers: 1, maxPlayers: 1 },
  load: () => import('./demo'),
}
const games = [demo, ...library.games]
const targets = [
  { width: 1280, height: 720, ratio: '16:9' },
  { width: 1920, height: 1080, ratio: '16:9' },
  { width: 1280, height: 800, ratio: '16:10' },
  { width: 1024, height: 768, ratio: '4:3' },
  { width: 1080, height: 1920, ratio: '9:16' },
  { width: 3840, height: 2160, ratio: '16:9' },
]

function Stats({ history, paused }: { history: FrameMetrics[]; paused: boolean }) {
  const last = history.at(-1)
  const peak = Math.max(60, ...history.map(s => s.fps))
  const points = history.map((s, i) => (24-history.length+i)*3 + ',' + (20-s.fps/peak*17))
  return <div className="stats" aria-label="Performance">
    <svg viewBox="0 0 72 22" aria-hidden="true">
      <path d="M0 20H72M0 11H72M0 2H72" stroke="#363636" strokeWidth="1"/>
      <polyline points={points.join(' ')} fill="none" stroke="currentColor" />
    </svg>
    <span data-testid="fps">{paused ? 'Paused' : (last ? Math.round(last.fps) : '—') + ' FPS'}</span>
    <span title="Mean game update and draw time, excluding projection and overlays">
      {last && !paused ? last.frameMs.toFixed(2) : '—'} ms game</span>
  </div>
}

export function Sandbox({ studio }: { studio: Wall }) {
  const history = useHistory(course)
  const wall = history.current
  const [entry, setEntry] = useState(demo)
  const { minPlayers, maxPlayers } = entry.manifest
  const [players, setPlayers] = useState(1)
  const [run, restart] = useState(0)
  const [target, changeTarget] = useState(targets[1])
  const [speed, setSpeed] = useState(1)
  const [paused, pause] = useState(false)
  const [debug, toggleDebug] = useState(false)
  const [tool, setTool] = useState<Tool>('select')
  const [selected, select] = useState('')
  const [features, ready] = useState<Features | null>(null)
  const [metrics, measure] = useState<FrameMetrics[]>([])
  const [error, fail] = useState('')
  const [notice, notify] = useState('')
  const screen = useRef<HTMLCanvasElement>(null)
  const overlay = useRef<HTMLCanvasElement>(null)
  const runner = useRef<ReturnType<typeof createPreview> | null>(null)
  const ratio = target.width / target.height
  const active = wall.objects.find(o => o.id === selected)
  const [draft, previewObject] = useState<WallObject>()
  // Preview each pointer move for live games. History and older games see only the final drop.
  const previewWall = useMemo(() => draft ? editWall(wall, draft) ?? wall : wall, [draft, wall])
  const options = { target, speed, wall: previewWall, debug, paused }

  useLayoutEffect(() => {
    try {
      const preview = createPreview(screen.current!, overlay.current!, sessionSaves(), options, ready,
        sample => measure(prev => [...prev.slice(-23), sample]), fail)
      runner.current = preview
      return () => { runner.current = null; preview.dispose() }
    } catch (e) { fail(String(e)) }
  }, [])
  useLayoutEffect(() => { runner.current?.sync(options) }, [previewWall, speed, debug, paused, target])
  useLayoutEffect(() => {
    if (!runner.current) return
    measure([])
    fail('')
    void runner.current.load(entry.load, entry.manifest.id, players)
  }, [entry, players, run])

  function choose(next: Wall) {
    previewObject(undefined)
    history.reset(next)
    setTool('select')
    select('')
  }
  function change(next: WallObject) {
    const edited = editWall(wall, next)
    if (!edited) { notify('Limit of 256 objects reached'); return }
    history.commit(edited)
    select(next.id)
    setTool('select')
  }
  function remove() {
    if (active) history.commit({ ...wall, objects: wall.objects.filter(o => o.id !== selected) })
    select('')
  }
  function duplicate() {
    if (active) change(copyObject(active))
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.target as HTMLElement)?.closest('input, select') || e.repeat) return
      const k = e.key.toLowerCase()
      if (k === 'escape') {
        if (tool !== 'select') setTool('select')
        else if (features && !error) pause(p => !p)
      } else if (k === 'delete') remove()
      else if (e.ctrlKey || e.metaKey) {
        if (k === 'z' && !e.shiftKey) history.undo()
        else if (k === 'y' || k === 'z') history.redo()
        else if (k === 'd') { e.preventDefault(); duplicate() }
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  return <section className="sandbox studio" aria-label="Developer sandbox">
    <header>
      <h1>
        <select aria-label="Sandbox game" value={entry.manifest.id} onChange={e => {
          const next = games.find(g => g.manifest.id === e.target.value)!
          setEntry(next)
          setPlayers(next.manifest.minPlayers)
          pause(false)
          e.currentTarget.blur()
        }}>
          <option value="">Ricochet</option>
          {library.games.length > 0 && <optgroup label="Installed games">
            {library.games.map(({ manifest: m }) => <option key={m.id} value={m.id}>{m.title}</option>)}
          </optgroup>}
        </select><ChevronDown />
      </h1>
      {entry === demo && <span className="state">Built-in demo</span>}
      {maxPlayers > minPlayers && <select className="player-count" aria-label="Sandbox players" value={players}
        onChange={e => { setPlayers(+e.target.value); e.currentTarget.blur() }}>
        {Array.from({ length: maxPlayers-minPlayers+1 }, (_, i) =>
          <option key={i} value={i+minPlayers}>{i+minPlayers}P</option>)}
      </select>}
      <div className="spacer" />
      <div className="switch" role="group" aria-label="Simulation speed">
        {[.25, .5, 1].map(s => <button key={s} aria-pressed={speed === s} onClick={() => setSpeed(s)}>{s}×</button>)}
      </div>
      <button className="secondary" onClick={() => { pause(false); restart(v => v+1) }}><RotateCcw />Restart</button>
      <button className="secondary" disabled={!features || !!error} title="Pause and advance 1/60 second"
        onClick={() => { pause(true); runner.current?.step() }}><StepForward />Step</button>
      <button className="primary" disabled={!features || !!error} onClick={() => pause(!paused)}>
        {paused ? <Play /> : <Pause />}{paused ? 'Resume' : 'Pause'}</button>
    </header>
    <div className="workspace">
      <section className="surface">
        <div className="bar">
          <button aria-label="Select" aria-pressed={tool === 'select'} title="Select or move" onClick={() => setTool('select')}><MousePointer2 /></button>
          <button aria-pressed={tool === 'rectangle'} onClick={() => setTool('rectangle')}><Square />Rectangle</button>
          <button aria-pressed={tool === 'circle'} onClick={() => setTool('circle')}><Circle />Circle</button>
          <em />
          <button aria-label="Undo" title="Undo" disabled={!history.canUndo} onClick={history.undo}><Undo2 /></button>
          <button aria-label="Redo" title="Redo" disabled={!history.canRedo} onClick={history.redo}><Redo2 /></button>
          <div className="spacer" />
          <button aria-pressed={debug} onClick={() => toggleDebug(!debug)}
            title={features?.hasDebug ? 'Show game collision shapes' : 'This game exposes only mapped wall outlines'}>
            <ScanLine />{features?.hasDebug ? 'Collisions' : 'Wall outlines'}</button>
        </div>
        <div className="stage">
          <div className="bounds mapping" style={{ aspectRatio: String(ratio), width: 'min(100cqw, '+ratio*100+'cqh)' }}>
            <canvas ref={screen} data-testid="sandbox-view" width={target.width} height={target.height} />
            <div className="play-area" style={{ inset: viewport(wall, target).inset }}>
              <canvas ref={overlay} data-testid="sandbox-debug" width={wall.width} height={wall.height} hidden={!debug} />
              <WallEditor overlay grid={false} selected={selected} select={select} tool={tool} wall={wall}
                preview={features?.hasLiveWall ? previewObject : undefined} commit={change} />
            </div>
          </div>
          {error && <div role="alert">Game stopped. {error}</div>}
        </div>
        <footer>
          <Stats history={metrics} paused={paused || !!error} />
          <div className="spacer" />
          <label><Monitor />
            <select aria-label="Projector resolution" value={targets.indexOf(target)}
              onChange={e => { changeTarget(targets[+e.target.value]); e.currentTarget.blur() }}>
              {targets.map(({ width, height, ratio }, i) =>
                <option value={i} key={i}>{width} × {height} · {ratio}</option>)}
            </select>
          </label>
        </footer>
      </section>
      <Inspector wall={wall} active={active} select={select} change={change} duplicate={duplicate} remove={remove}>
        <Layouts studio={studio} wall={wall} choose={choose} />
      </Inspector>
    </div>
    <div className="bottom">
      {tool !== 'select' ? 'Drag on the wall to draw · Esc to cancel' :
        <>{entry === demo && <><kbd>←</kbd><kbd>→</kbd> Paddle <kbd>Space</kbd> Serve</>}<kbd>Esc</kbd> Pause</>}
      <div className="spacer" />
      {features && <><i className="on"/>{features.hasLiveWall ? 'Live wall edits' : 'Wall edits restart game'}<span>·</span></>}
      Monitor only
    </div>
    {notice && <button className="toast" onClick={() => notify('')}>{notice}<X /></button>}
  </section>
}
