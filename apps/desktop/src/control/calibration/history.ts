import { useState } from 'react'
import type { Setup } from '../../bridge'

type History = { past: Setup[]; current: Setup; future: Setup[] }

export function useHistory(initial: Setup) {
  const [history, set] = useState<History>({ past: [], current: initial, future: [] })
  const { current, past, future } = history
  return {
    current, canUndo: past.length > 0, canRedo: future.length > 0,
    reset(next: Setup) { set({ past: [], current: next, future: [] }) },
    commit(next: Setup) {
      if (JSON.stringify(current) === JSON.stringify(next)) return
      set({ past: [...past.slice(-79), current], current: next, future: [] })
    },
    undo() {
      if (past.length) set({ past: past.slice(0,-1), current: past.at(-1)!, future: [current, ...future] })
    },
    redo() {
      if (future.length) set({ past: [...past, current], current: future[0], future: future.slice(1) })
    },
  }
}
