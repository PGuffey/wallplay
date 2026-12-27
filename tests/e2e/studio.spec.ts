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
