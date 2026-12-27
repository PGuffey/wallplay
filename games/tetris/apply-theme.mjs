// Optional local skin for the existing Enhanced-Tetris checkout. The normal
// Wallplay build remains independent of wallplay_resources and its contents.
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

const here = path => new URL(path, import.meta.url)
const upstream = '../../wallplay_resources/upstream/Enhanced-Tetris/'
const read = path => readFile(here(path), 'utf8')
let html = (await read(upstream + 'enhanced-tetris.html')).replaceAll('\r\n', '\n')
const license = await read(upstream + 'LICENSE')
const face = await readFile(here('../../apps/desktop/src/control/type/WallplayWide.ttf'), 'base64')
const css = await read('src/view/theme.css')
const { outputFiles } = await build({
  entryPoints: [fileURLToPath(here('src/view/palette.ts'))], bundle: true,
  format: 'iife', globalName: 'WallplaySkin', write: false,
})

// Fail on a changed upstream renderer instead of leaving partially themed surfaces.
function style(pattern, replacement) {
  let count = 0
  html = html.replace(pattern, () => { count++; return replacement })
  if (count !== 1) throw Error('Check upstream styling hook: ' + pattern)
}

style('<!DOCTYPE html>', '<!DOCTYPE html>\n<!--\n' + license + '\n-->')
style(/<style>[\s\S]*?<\/style>/, '<style>\n' +
  '@font-face{font-family:"Wallplay Wide";src:url(data:font/ttf;base64,' + face + ')}\n' +
  css + '\n</style>')
style('<script>', '<script>\n' + outputFiles[0].text +
  '\nfor (const [name, value] of Object.entries(WallplaySkin.hues)) ' +
  'document.documentElement.style.setProperty("--" + name, value);\n')
style(/const colors = \[[\s\S]*?\];/, 'const colors = WallplaySkin.faces;')

// Only replace drawing operations. Retain the existing piece and board state.
style(/ctx.shadowBlur = 3;[\s\S]*?ctx.fillStyle = color;/,
  'WallplaySkin.paint(ctx, offsetX + x * previewBlockSize, offsetY + y * previewBlockSize, color);')
style(/function lightenColor\([\s\S]*?(?=function drawPreview)/, '')
style(/function drawGridBackground\(ctx, canvas\) \{[\s\S]*?\n    \}/,
  'function drawGridBackground(ctx) { WallplaySkin.backdrop(ctx); }')
style(/function createGridCache\(\) \{[\s\S]*?\n    \}/,
  'function createGridCache() { WallplaySkin.backdrop(gridCtx); }')
style(/boardCtx.fillStyle = currentColor;[\s\S]*?blockSize - 2\s*\);/,
  'WallplaySkin.paint(boardCtx, (currentPiecePos.x + x) * blockSize, boardY * blockSize, currentColor);')
style(/boardCtx.fillStyle = board\[y\]\[x\];[\s\S]*?blockSize - 2\s*\);/,
  'WallplaySkin.paint(boardCtx, x * blockSize, y * blockSize, board[y][x]);')
style(/context.fillRect\(\s*\(ghostPos.x[\s\S]*?blockSize - 4\s*\);/,
  'WallplaySkin.ghost(context, (ghostPos.x + x) * blockSize, (ghostPos.y + y) * blockSize, currentColor);')
style('ctx.filter = "blur(0.2px)";', 'ctx.filter = "none";')
style('context.shadowBlur = 3;', 'context.shadowBlur = 5;')
style(/context.fillRect\(\s*\(currentPiecePos.x[\s\S]*?blockSize - 2\s*\);/,
  'WallplaySkin.paint(context, (currentPiecePos.x + x) * blockSize, (currentPiecePos.y + y) * blockSize, currentColor);')
style('var(--tetris-cyan)', 'var(--cyan)')
style('rgba(57, 255, 20, 0.8)', 'rgba(5, 214, 253, 0.55)')
style('"Press Start 2P", monospace', '"Wallplay Wide", monospace')

// Separate captions from changing values and retain upstream control labels.
html = html.replace(/(HIGH SCORE|SCORE|LEVEL):/g, '$1\n')
const controls = html.match(/<div id="controls">[\s\S]*?class="control-title">[^<]+<\/div>([\s\S]*?)<\/div>/)
if (!controls) throw Error('Missing controls')
const keys = controls[1].trim().split('<br />').map(text => {
  const [key, action] = text.trim().split(' : ')
  return '<span><kbd>' + key + '</kbd> ' + action + '</span>'
})
style(controls[0], '<div id="controls">' + keys.join('') + '</div>')

const result = here('dist/index.html')
await mkdir(here('dist/'), {recursive: true})
await writeFile(result, html)
console.log('Themed local preview:', fileURLToPath(result))
