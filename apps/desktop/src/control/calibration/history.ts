import { useState } from 'react'

type History<T> = { past: T[]; current: T; future: T[] }

export function useHistory<T>(initial: T, limit = 80) {
  const [history, set] = useState<History<T>>({ past: [], current: initial, future: [] })
  const { current, past, future } = history
  return {
    current, canUndo: past.length > 0, canRedo: future.length > 0,
    reset(next: T) { set({ past: [], current: next, future: [] }) },
    commit(next: T) {
      if (JSON.stringify(current) === JSON.stringify(next)) return
      set({ past: [...past, current].slice(-limit), current: next, future: [] })
    },
    undo() {
      if (past.length) set({ past: past.slice(0,-1), current: past.at(-1)!, future: [current, ...future] })
    },
    redo() {
      if (future.length) set({ past: [...past, current], current: future[0], future: future.slice(1) })
    },
  }
}
