import type { Wall, WallObject } from '@wallplay/contracts'
import { fitObject } from '@wallplay/geometry'

export function editWall(wall: Wall, object: WallObject): Wall | undefined {
  const item = fitObject(object, wall)
  const exists = wall.objects.some(o => o.id === item.id)
  if (!exists && wall.objects.length >= 256) return
  return { ...wall, objects: exists ? wall.objects.map(o => o.id === item.id ? item : o) :
    [...wall.objects, item] }
}

export function copyObject(o: WallObject): WallObject {
  return { ...o, id: crypto.randomUUID(), name: o.name.slice(0,55)+' copy', x: o.x+32, y: o.y+32 }
}
