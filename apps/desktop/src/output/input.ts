import type { Action } from '@wallplay/game-sdk'

const scheme: Record<Action, string[]> = {
  left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'],
  primary: ['Space', 'KeyF'], secondary: ['ShiftRight', 'KeyG'],
}
export function input(target: Window) {
  const held = new Set<string>()
  const press = (e: KeyboardEvent) => {
    const focused = e.target as HTMLElement | null
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey ||
        focused?.closest?.('input, select, textarea, [contenteditable]')) return
    if (Object.values(scheme).some(keys => keys.includes(e.code))) {
      e.preventDefault()
      held.add(e.code)
    }
  }
  const release = (e: KeyboardEvent) => held.delete(e.code)
  const clear = () => held.clear()
  target.addEventListener('keydown', press)
  target.addEventListener('keyup', release)
  target.addEventListener('blur', clear)
  return {
    pressed: (player: number, action: Action) => held.has(scheme[action][player - 1]),
    clear,
    dispose() {
      clear()
      target.removeEventListener('keydown', press)
      target.removeEventListener('keyup', release)
      target.removeEventListener('blur', clear)
    },
  }
}
