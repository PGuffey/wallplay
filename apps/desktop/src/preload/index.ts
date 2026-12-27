import { contextBridge, ipcRenderer } from 'electron'
import type { Desktop } from '../bridge'
const api: Desktop = {
  displays: () => ipcRenderer.invoke('displays'),
  load: id => ipcRenderer.invoke('load', id),
  save: state => ipcRenderer.invoke('save', state),
  sandboxLayouts: () => ipcRenderer.invoke('sandbox-layouts'),
  saveSandbox: layouts => ipcRenderer.invoke('save-sandbox', layouts),
  exportWall: wall => ipcRenderer.invoke('export', wall),
  output: id => ipcRenderer.invoke('output', id),
  onClosed(callback) {
    ipcRenderer.on('output-closed', callback)
    return () => { ipcRenderer.removeListener('output-closed', callback) }
  },
  loadGame: id => ipcRenderer.invoke('load-game', id),
  saveGame: (id, data) => ipcRenderer.invoke('save-game', id, data),
}
contextBridge.exposeInMainWorld('desktop', api)
