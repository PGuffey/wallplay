import { projectionProfile, wallLayout } from '@wallplay/contracts'
import { identityCorners } from '@wallplay/geometry'
import type { Setup } from '../bridge'

export const studio = wallLayout.parse({
  version: 1, id: 'studio', name: 'Studio wall', width: 1600, height: 900,
  objects: [
    { id: 'frame', kind: 'rectangle', name: 'Picture frame', x: 242, y: 214, width: 310, height: 394 },
    { id: 'clock', kind: 'circle', name: 'Clock', x: 1072, y: 158, width: 224, height: 224 },
    { id: 'shelf', kind: 'rectangle', name: 'Shelf', x: 826, y: 570, width: 564, height: 62 },
  ],
})

export function defaultProfile(displayId: string) {
  return projectionProfile.parse({ version: 1, id: 'screen-' + displayId, displayId,
    layoutId: studio.id, corners: identityCorners() })
}

export function validateSetup(input: Setup) {
  const wall = wallLayout.parse(input.wall)
  const profile = projectionProfile.parse(input.profile)
  if (wall.id !== studio.id || wall.id !== profile.layoutId ||
      profile.id !== defaultProfile(profile.displayId).id) throw Error('Mismatched wall and display')
  return { wall, profile }
}
