import { app, dialog, ipcMain } from 'electron'
import { writeFile } from 'node:fs/promises'
import { wallLayout } from '@wallplay/contracts'
import { displays, windows } from './windows'
import { storage } from './storage'

app.setName('Wallplay')
if (process.env.WALLPLAY_E2E === '1' && process.env.WALLPLAY_DATA) {
  app.setPath('userData', process.env.WALLPLAY_DATA)
}
app.on('window-all-closed', () => app.quit())
app.whenReady().then(async () => {
  const store = storage(app.getPath('userData'))
  const { control, start, setOutput } = windows()
  ipcMain.handle('displays', displays)
  ipcMain.handle('load', (_, key) => store.load(key))
  ipcMain.handle('save', (_, state) => store.save(state))
  ipcMain.handle('output', (_, key) => setOutput(key))
  ipcMain.handle('load-game', (_, key) => store.loadGame(key))
  ipcMain.handle('save-game', (_, key, data) => store.saveGame(key, data))
  ipcMain.handle('sandbox-layouts', () => store.sandboxLayouts())
  ipcMain.handle('save-sandbox', (_, layouts) => store.saveSandbox(layouts))
  ipcMain.handle('export', async (_, input) => {
    const wall = wallLayout.parse(input)
    const { filePath } = await dialog.showSaveDialog(control, {
      defaultPath: wall.id + '.json', filters: [{ name: 'Wall layout', extensions: ['json'] }],
    })
    if (!filePath) return false
    await writeFile(filePath, JSON.stringify(wall, null, 2) + '\n')
    return true
  })
  await start()
})
