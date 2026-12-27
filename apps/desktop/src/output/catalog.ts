import { gameManifest, type Manifest } from '@wallplay/contracts'
import type { GameModule } from '@wallplay/game-sdk'

export type Entry = { manifest: Manifest; load: () => Promise<GameModule> }
export function catalog(manifests: Record<string, unknown>, modules: Record<string, Entry['load']>) {
  const games: Entry[] = []
  const errors: string[] = []
  const ids = new Set<string>()
  for (const [file, value] of Object.entries(manifests)) {
    const result = gameManifest.safeParse(value)
    if (!result.success) {
      const issue = result.error.issues[0]
      errors.push(file + ' — ' + issue.path.join('.') + ' ' + issue.message)
      continue
    }
    const m = result.data
    const load = modules[file.replace(/game\.json$/, m.entry)]
    if (ids.has(m.id)) errors.push('Duplicate game ID: ' + m.id)
    else if (!load) errors.push('Missing entry for ' + m.title + ' — ' + m.entry)
    else { ids.add(m.id); games.push({ manifest: m, load }) }
  }
  return { games, errors }
}

export const library = catalog(
  import.meta.glob('../../../../games/*/game.json', { eager: true, import: 'default' }),
  import.meta.glob<GameModule>('../../../../games/*/src/index.ts'),
)
