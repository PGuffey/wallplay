import { dirname, relative, resolve, sep } from 'node:path'
import ts from 'typescript-eslint'

const allowed = {
  contracts: [], geometry: ['contracts'], projection: ['contracts', 'geometry'],
  'game-sdk': ['contracts'], desktop: ['contracts', 'geometry', 'projection', 'game-sdk'],
  game: ['contracts', 'geometry', 'game-sdk'],
}
const boundaries = {
  create(ctx) {
    const file = relative(process.cwd(), ctx.filename).split(sep).join('/')
    const [root, name] = file.split('/')
    const scope = root === 'games' ? 'game' : name
    function check(node) {
      const source = node.source?.value
      if (typeof source !== 'string') return
      const target = source.startsWith('.') ? relative(process.cwd(),
        resolve(dirname(ctx.filename), source)).split(sep).join('/') : ''
      const invalid = (target && !target.startsWith(root + '/' + name + '/')) ||
        (source.startsWith('@wallplay/') && !allowed[scope]?.includes(source.slice(10))) ||
        (scope !== 'desktop' && (source === 'electron' || source.startsWith('node:')))
      if (invalid) ctx.report({ node, message: 'Invalid workspace dependency: ' + source })
    }
    return { ImportDeclaration: check, ExportNamedDeclaration: check, ExportAllDeclaration: check, ImportExpression: check }
  },
}
export default ts.config(
  { ignores: ['**/dist/**', 'wallplay_resources/**'] }, ...ts.configs.recommended,
  {
    files: ['apps/*/src/**/*.{ts,tsx}', 'games/*/src/**/*.{ts,tsx}', 'packages/*/src/**/*.ts'],
    plugins: { wallplay: { rules: { boundaries } } }, rules: { 'wallplay/boundaries': 'error' },
  },
)
