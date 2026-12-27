import { Play, Scan } from 'lucide-react'
import { useState } from 'react'
import { library, type Entry } from '../../output/catalog'

export function Library({ back, start }: { back(): void; start(entry: Entry, players: number, volume: number): void }) {
  const [volume, setVolume] = useState(70)
  const [players, setPlayers] = useState<Record<string,number>>({})
  return <section className="library">
    <header><h1>Game <span>library</span></h1>
      {library.games.length > 0 && <label>Volume <input type="range" value={volume}
        onChange={e => setVolume(+e.target.value)} /> {volume}%</label>}</header>
    {library.errors.map(e => <p key={e} role="alert">{e}</p>)}
    {library.games.length === 0 && <div className="empty">
      <svg className="controller" aria-hidden="true" viewBox="0 0 32 18" shapeRendering="crispEdges">
        <path fill="currentColor" d="M5 1h6v1h10V1h6v1h2v3h1v4h1v6h-1v1h-1v1h-4v-1h-2v-2h-2v-1H11v1H9v2H7v1H3v-1H2v-1H1V9h1V5h1V2h2z" />
        <path fill="#0a0a0a" d="M7 5h2v2h2v2H9v2H7V9H5V7h2zM13 9h2v1h-2zm4 0h2v1h-2zm5-1h2v2h-2zm3-3h2v2h-2z"/>
      </svg>
      <h2>No games installed</h2>
      <p>You can map your wall and test the projector before adding a game.</p>
      <button aria-label="Calibrate wall" className="primary" onClick={back}><Scan />Calibrate wall</button>
    </div>}
    {library.games.map(entry => {
      const {title, id, minPlayers, maxPlayers} = entry.manifest
      const count = players[id] ?? minPlayers
      return <article key={id}><h2>{title}</h2>
        <label>Players <select value={count} onChange={e => setPlayers({...players, [id]: +e.target.value})}>
          {Array.from({length: maxPlayers-minPlayers+1}, (_,i) => <option key={i}>{minPlayers+i}</option>)}
        </select></label>
        <button aria-label="Play" className="primary" onClick={() => start(entry, count, volume/100)}><Play />Play</button>
      </article>
    })}
  </section>
}
