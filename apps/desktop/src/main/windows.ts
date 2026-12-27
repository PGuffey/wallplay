import { BrowserWindow, screen } from 'electron'
import { join } from 'node:path'

const testing = process.env.WALLPLAY_E2E === '1'
const page = join(__dirname, 'ui/index.html')
const webPreferences = { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false }
function restrict(win: BrowserWindow) {
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', event => event.preventDefault())
}

export function displays() {
  return screen.getAllDisplays().map((d, i) => ({
    id: String(d.id), name: d.label || 'Display ' + (i + 1),
    width: Math.round(d.size.width * d.scaleFactor), height: Math.round(d.size.height * d.scaleFactor),
  }))
}
export function windows() {
  const control = new BrowserWindow({ width: 1440, height: 930, minWidth: 1020, minHeight: 700,
    backgroundColor: '#070707', autoHideMenuBar: true, show: !testing,
    webPreferences: { ...webPreferences, preload: join(__dirname, 'preload.cjs') } })
  control.removeMenu()
  restrict(control)
  let output: BrowserWindow | undefined
  let target: string | null = null
  control.on('closed', () => output?.close())
  screen.on('display-removed', (_event, d) => { if (String(d.id) === target) output?.close() })
  async function setOutput(id: string | null) {
    if (!id) { output?.close(); return }
    if (output) return
    const display = screen.getAllDisplays().find(d => String(d.id) === id)
    if (!display) throw Error('Display disconnected. Reopen Wallplay to refresh displays.')
    target = id
    output = new BrowserWindow({ ...display.bounds, frame: false, fullscreen: !testing, show: !testing,
      webPreferences, backgroundColor: '#000000' })
    restrict(output)
    output.webContents.on('before-input-event', (_, input) => {
      if (input.key === 'Escape' && input.type === 'keyDown') output?.close()
    })
    output.on('closed', () => {
      output = undefined
      target = null
      if (!control.isDestroyed()) control.webContents.send('output-closed')
    })
    await output.loadFile(page, { hash: 'output' })
    if (!testing && screen.getDisplayMatching(control.getBounds()).id !== display.id) control.focus()
  }
  const hash = process.argv.includes('--sandbox') ? 'sandbox' : ''
  return { control, setOutput, start: () => control.loadFile(page, { hash }) }
}
