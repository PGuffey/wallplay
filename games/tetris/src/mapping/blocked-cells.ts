import type { Wall } from '@wallplay/contracts'
import { intersectsRect } from '@wallplay/geometry'

// Geometry adapter only. The eventual game supplies its own board dimensions.
export function blockedCells(wall: Wall, columns: number, rows: number) {
  if (![columns, rows].every(v => Number.isSafeInteger(v) && v > 0) || columns * rows > 1_000_000) {
    throw new RangeError('Invalid grid size')
  }
  const width = wall.width / columns, height = wall.height / rows
  return Array.from({ length: rows }, (_, y) => Array.from({ length: columns }, (_, x) =>
    wall.objects.some(o => intersectsRect(o, { x: x * width, y: y * height, width, height }))))
}
