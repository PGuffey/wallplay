import type { Profile, Wall } from '@wallplay/contracts'
export type DisplayInfo = { id: string; name: string; width: number; height: number }
export type Setup = { wall: Wall; profile: Profile }
export interface Desktop {
  displays(): Promise<DisplayInfo[]>
  load(displayId: string): Promise<Setup>
  save(setup: Setup): Promise<void>
  sandboxLayouts(): Promise<Wall[]>
  saveSandbox(layouts: Wall[]): Promise<void>
  exportWall(wall: Wall): Promise<boolean>
  output(displayId: string | null): Promise<void>
  onClosed(callback: () => void): () => void
  loadGame(id: string): Promise<unknown>
  saveGame(id: string, data: unknown): Promise<void>
}
declare global {
  interface Window { desktop: Desktop }
}
