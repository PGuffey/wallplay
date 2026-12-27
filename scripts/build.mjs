import { build } from 'esbuild'
import { build as bundleWeb } from 'vite'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../apps/desktop/', import.meta.url))
await build({
  entryPoints: { main: resolve(root, 'src/main/index.ts'), preload: resolve(root, 'src/preload/index.ts') },
  bundle: true, platform: 'node', target: 'node22', external: ['electron'],
  outdir: resolve(root, 'dist'), format: 'cjs', outExtension: { '.js': '.cjs' },
})
await bundleWeb({
  root, base: './', publicDir: false,
  build: { outDir: 'dist/ui', emptyOutDir: true, target: 'es2023' },
})
