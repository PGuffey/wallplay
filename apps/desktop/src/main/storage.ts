import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { id, wallLayout } from '@wallplay/contracts'
import type { Setup } from '../bridge'
import { defaultProfile, studio, validateSetup } from './session'

async function read(path: string, fallback: unknown) {
  try { return JSON.parse(await readFile(path, 'utf8')) }
  catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return fallback
    throw err
  }
}
async function write(path: string, data: unknown) {
  const json = JSON.stringify(data, null, 2)
  if (!json || json.length > 4_000_000) throw Error('Invalid or oversized save')
  await mkdir(dirname(path), { recursive: true })
  const temp = path + '.' + randomUUID() + '.tmp'
  await writeFile(temp, json + '\n')
  await rename(temp, path)
}

const layouts = wallLayout.array().max(50).refine(items =>
  new Set(items.map(w => w.id)).size === items.length, 'Duplicate sandbox layout')

export function storage(root: string) {
  const sandbox = join(root, 'sandbox', 'layouts.json')
  const layout = join(root, 'layouts', studio.id + '.json')
  const profileFile = (key: string) => join(root, 'profiles', id.parse(key) + '.json')
  const gameFile = (key: string) => join(root, 'saves', id.parse(key), 'save.json')
  return {
    sandboxLayouts: async () => layouts.parse(await read(sandbox, [])),
    saveSandbox: async (items: unknown) => write(sandbox, layouts.parse(items)),
    async load(displayId: string) {
      const profile = defaultProfile(displayId)
      return validateSetup({ wall: await read(layout, studio),
        profile: await read(profileFile(profile.id), profile) })
    },
    async save(setup: Setup) {
      const { wall, profile } = validateSetup(setup)
      await write(layout, wall)
      await write(profileFile(profile.id), profile)
    },
    loadGame: (key: string) => read(gameFile(key), null),
    saveGame: (key: string, data: unknown) => write(gameFile(key), data),
  }
}
