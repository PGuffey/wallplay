import { test, expect, _electron as electron } from '@playwright/test'
import { cp, mkdir, readdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { execFileSync } from 'node:child_process'

// Build disposable game libraries so installed games and private resources
// can never change either scenario.
async function buildStudio(root: string, withGame = false) {
  for (const file of ['apps/desktop/src','apps/desktop/index.html','apps/desktop/package.json',
    'scripts/build.mjs','tsconfig.base.json','apps/desktop/tsconfig.json']) {
    await cp(resolve(file), resolve(root, file), { recursive: true })
  }
  if (withGame) await cp(resolve('tests/fixtures/probe'), resolve(root, 'games/probe'), { recursive: true })
  execFileSync(process.execPath, ['scripts/build.mjs'], { cwd: root, windowsHide: true, stdio: 'pipe' })
  return resolve(root, 'apps/desktop')
}

test('calibrate, project and reopen an empty wall without games', async ({}, info) => {
  const data = info.outputPath('data')
  await mkdir(data, { recursive: true })
  const app = await electron.launch({
    args: [await buildStudio(info.outputPath('studio'))], env: { ...process.env, WALLPLAY_E2E: '1', WALLPLAY_DATA: data },
  })
  try {
    const page = await app.firstWindow()
    const errors: string[] = []
    page.on('pageerror', e => errors.push(e.message))
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    const wall = page.getByTestId('wall')
    await expect(wall).toBeVisible()
    await expect(wall.locator('canvas').first()).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    expect(await page.evaluate(() => Array.from(document.fonts)
      .some(face => face.family.includes('Wallplay Wide') && face.status === 'loaded'))).toBe(true)
    await page.screenshot({path: info.outputPath('editor.png')})
    const box = (await wall.boundingBox())!
    await page.getByLabel('Width', { exact: true }).fill('325')
    await page.getByLabel('Width', { exact: true }).press('Enter')
    await expect(page.getByText('325 × 394')).toBeVisible()
    await button('Circle').click()
    await page.mouse.move(box.x+box.width*.42, box.y+box.height*.5)
    await page.mouse.down()
    await page.mouse.move(box.x+box.width*.54, box.y+box.height*.7, {steps: 6})
    await page.mouse.up()
    await expect(page.getByLabel('Name', {exact:true})).toHaveValue('Circle 2')
    await button('Undo').click()
    await expect(page.getByText('Circle 2')).toHaveCount(0)
    await button('Redo').click()
    await expect(page.getByText('Circle 2')).toHaveCount(1)
    await button('Save layout').click()
    await expect(page.getByRole('status')).toHaveText('Wall and alignment saved')
    await page.getByRole('status').click()
    await page.reload()
    await expect(page.getByText('Circle 2')).toHaveCount(1)
    await button('Align output').click()
    await button('Top left').press('Shift+ArrowRight')
    await page.screenshot({path: info.outputPath('alignment.png')})
    await button('Save layout').click()
    await expect(page.getByRole('status')).toBeVisible()
    const [profile] = await readdir(resolve(data, 'profiles'))
    expect(JSON.parse(await readFile(resolve(data,'profiles',profile),'utf8')).corners[0].x).toBe(0.01)
    const outputReady = app.waitForEvent('window')
    await button('Open output').click()
    const output = await outputReady
    output.on('pageerror', e => errors.push(e.message))
    await expect.poll(() => output.evaluate(() => document.querySelector('canvas')?.width)).toBeGreaterThan(300)
    await output.screenshot({path: info.outputPath('projected.png')})
    await button('Stop output').click()
    await button('Map objects').click()
    for (let n=0; n<4; n++) await button('Delete object').click()
    await page.getByRole('status').click()
    await button('Save layout').click()
    await expect(page.getByRole('status')).toBeVisible()
    await page.reload()
    await expect(page.getByText('Select a wall object', {exact:false})).toBeVisible()
    await button('Library').click()
    await expect(page.getByText('No games installed')).toBeVisible()
    await page.screenshot({path:info.outputPath('library.png')})
    await button('Calibrate wall').click()
    await expect(wall).toBeVisible()
    expect(errors).toEqual([])
  } finally { await app.close() }
})

test('a bundled game appears automatically, launches and can be restarted', async ({}, info) => {
  const data = info.outputPath('data')
  await mkdir(data, {recursive:true})
  const app = await electron.launch({
    args:[await buildStudio(info.outputPath('studio'), true)],
    env:{...process.env, WALLPLAY_E2E:'1', WALLPLAY_DATA:data},
  })
  try {
    const page = await app.firstWindow()
    const button = (name: string) => page.getByRole('button',{name,exact:true})
    await app.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()[0].setSize(1070,750))
    await expect(page.getByTestId('wall').locator('canvas').first()).toBeVisible()
    await page.screenshot({path:info.outputPath('compact.png')})
    await button('Library').click()
    await expect(page.getByText('Integration probe')).toBeVisible()
    await page.screenshot({path:info.outputPath('games.png')})
    await page.getByLabel('Players').selectOption('2')
    for (let n=0;n<2;n++) {
      await button('Play').click()
      await button('Pause').click()
      await button('Resume').click()
      await button('Exit game').click()
      await expect(button('Play')).toBeVisible()
    }
  } finally { await app.close() }
})

test('sandbox edits, steps, saves a separate layout and supports library games', async ({}, info) => {
  test.setTimeout(180000)
  const data = info.outputPath('data')
  await mkdir(data, { recursive: true })
  const app = await electron.launch({
    args: [await buildStudio(info.outputPath('studio'), true)],
    env: { ...process.env, WALLPLAY_E2E: '1', WALLPLAY_DATA: data },
  })
  try {
    const page = await app.firstWindow()
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    const sandbox = page.getByRole('region', { name: 'Developer sandbox' })
    const layout = sandbox.getByLabel('Test layout', { exact: true })
    const screen = sandbox.getByTestId('sandbox-view')
    const overlay = sandbox.getByTestId('sandbox-debug')
    const editor = sandbox.getByTestId('wall')
    const pixels = () => overlay.evaluate((c: HTMLCanvasElement) => c.toDataURL())
    await button('Sandbox').click()
    await expect(screen).toHaveAttribute('width', '1920')
    await expect(button('Open output')).toHaveCount(0)
    await expect(sandbox.getByTestId('fps')).toHaveText(/^\d+ FPS/, { timeout: 15000 })
    await page.screenshot({ path: info.outputPath('sandbox.png') })
    await button('0.25×').click()
    await expect(button('0.25×')).toHaveAttribute('aria-pressed', 'true')
    await button('Collisions').click()
    await button('Pause').click()
    await expect(overlay).toBeVisible()
    const first = await pixels()
    await button('Step').click()
    expect((await pixels()) !== first).toBe(true)
    await expect(button('Resume')).toBeVisible()
    await layout.selectOption('empty')
    const noObstacle = await pixels()
    await button('Rectangle').click()
    const box = (await editor.boundingBox())!
    await page.mouse.move(box.x + box.width*.15, box.y + box.height*.25)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width*.35, box.y + box.height*.4, { steps: 3 })
    await expect.poll(async () => (await pixels()) !== noObstacle).toBe(true)
    await page.mouse.up()
    await expect(sandbox.getByLabel('Name', { exact: true })).toHaveValue('Rectangle 1')
    const x = sandbox.getByLabel('X', { exact: true })
    await x.fill('300')
    await x.press('Enter')
    const edge = () => overlay.evaluate((c: HTMLCanvasElement) =>
      c.getContext('2d')!.getImageData(300, 270, 1, 1).data[3])
    expect(await edge()).toBeGreaterThan(0)
    await button('Undo').click()
    expect(await edge()).toBe(0)
    await button('Redo').click()
    expect(await edge()).toBeGreaterThan(0)
    await button('Save test layout').click()
    await sandbox.getByLabel('Layout name').fill('Sandbox check')
    await button('Save').click()
    await expect(layout.locator('option:checked')).toHaveText('Sandbox check')
    await sandbox.getByLabel('Projector resolution').selectOption('3')
    await expect(screen).toHaveAttribute('width', '1024')
    await expect(screen).toHaveAttribute('height', '768')
    const fitted = (await editor.boundingBox())!
    expect(fitted.width/fitted.height).toBeCloseTo(16/9, 1)
    await page.screenshot({ path: info.outputPath('sandbox-debug.png') })
    await button('Restart').click()
    await expect(button('Pause')).toBeEnabled()
    await sandbox.getByLabel('Sandbox game').selectOption('probe')
    await sandbox.getByLabel('Sandbox players').selectOption('2')
    await expect(sandbox.getByText('Wall edits restart game', { exact: false })).toBeVisible()
    await expect(button('Wall outlines')).toBeVisible()
    await layout.selectOption('fixture')
    await expect(overlay).toHaveAttribute('width', '800')
    await button('Exit sandbox').click()
    await expect(page.getByLabel('Width', { exact: true })).toHaveValue('310')
    await expect(page.getByText('Unsaved changes')).toHaveCount(0)
    await page.reload()
    await button('Sandbox').click()
    await layout.selectOption({ label: 'Sandbox check' })
    await sandbox.getByRole('button', { name: /Rectangle 1/ }).click()
    await expect(x).toHaveValue('300')
    await button('Delete test layout').click()
    await button('Delete').click()
    await expect(layout).toHaveValue('arcade')
    await button('Library').click()
    await expect(page.getByText('Integration probe')).toBeVisible()
    await expect(page.getByText('Ricochet')).toHaveCount(0)
    expect(errors).toEqual([])
  } finally { await app.close() }
})

test('trace, edit and reopen a concave polygon in calibration and the sandbox', async ({}, info) => {
  test.setTimeout(150000)
  const data = info.outputPath('data')
  await mkdir(data, { recursive: true })
  const app = await electron.launch({
    args: [await buildStudio(info.outputPath('studio'))],
    env: { ...process.env, WALLPLAY_E2E: '1', WALLPLAY_DATA: data },
  })
  try {
    const page = await app.firstWindow()
    const errors: string[] = []
    page.on('pageerror', e => errors.push(e.message))
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    const editor = page.getByTestId('wall')
    await expect(editor.locator('canvas').first()).toBeVisible()
    const box = (await editor.boundingBox())!
    const pos = (x: number, y: number): [number, number] =>
      [box.x + x*box.width/1600, box.y + y*box.height/900]
    const click = (x: number, y: number) => page.mouse.click(...pos(x, y))
    await button('Polygon').click()
    await click(650, 100)
    await click(1000, 500)
    await click(1000, 100)
    await click(650, 500)
    await button('Finish').click()
    await expect(page.getByText(/Edges must enclose/)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByText('Unsaved changes')).toHaveCount(0)

    await page.keyboard.press('p')
    await click(650, 100)
    await click(820, 170)
    await page.keyboard.press('Backspace')
    await expect(button('Finish')).toBeDisabled()
    await page.keyboard.down('Shift')
    await click(1000, 106)
    await page.keyboard.up('Shift')
    for (const [x, y] of [[1000,220], [790,220], [790,500], [650,500], [650,100]]) await click(x, y)
    await expect(page.getByText('6 pts')).toBeVisible()
    await click(935, 335)
    await expect(page.getByText('Select a wall object', { exact: false })).toBeVisible()
    await click(700, 330)
    await page.mouse.dblclick(...pos(850, 100))
    await expect(page.getByText('7 pts')).toBeVisible()
    await page.mouse.click(...pos(850, 100), { button:'right' })
    await expect(page.getByText('6 pts')).toBeVisible()
    await page.mouse.move(...pos(650, 500))
    await page.mouse.down()
    await page.mouse.move(...pos(590, 500), { steps: 3 })
    await page.mouse.up()
    const x = page.getByLabel('X', { exact:true })
    expect(Number(await x.inputValue())).toBeLessThan(600)
    await button('Undo').click()
    expect(Number(await x.inputValue())).toBeGreaterThan(640)
    await button('Save layout').click()
    await expect(page.getByRole('status')).toHaveText('Wall and alignment saved')
    const saved = JSON.parse(await readFile(resolve(data, 'layouts/studio.json'), 'utf8'))
    expect(saved.objects.at(-1)).toMatchObject({ kind: 'polygon', points: [{x:0,y:0}, {x:1,y:0},
      {}, {}, {}, {x:0,y:1}] })
    await page.reload()
    await expect(page.getByText('6 pts')).toBeVisible()
    await button('Sandbox').click()
    const sandbox = page.getByRole('region', { name:'Developer sandbox' })
    await sandbox.getByLabel('Test layout', { exact:true }).selectOption('copy')
    await button('Collisions').click()
    await button('Pause').click()
    const overlay = sandbox.getByTestId('sandbox-debug')
    const edge = await overlay.evaluate((canvas: HTMLCanvasElement) => {
      const ctx = canvas.getContext('2d')!
      const painted = (x: number) => ctx.getImageData(x-4, 330, 9, 1).data.some(value => value > 0)
      return [painted(790), painted(1000)]
    })
    expect(edge).toEqual([true, false])
    await button('Polygon').click()
    const bounds = (await sandbox.getByTestId('wall').boundingBox())!
    for (const [x,y] of [[.2,.8], [.4,.76], [.32,.92]]) {
      await page.mouse.click(bounds.x + x*bounds.width, bounds.y + y*bounds.height)
    }
    await page.keyboard.press('Enter')
    await expect(sandbox.getByText('3 pts')).toBeVisible()
    await button('Exit sandbox').click()
    await expect(page.getByText('3 pts')).toHaveCount(0)
    expect(errors).toEqual([])
  } finally { await app.close() }
})
