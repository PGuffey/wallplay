import { schemas } from '@wallplay/contracts'
import { mkdirSync, writeFileSync } from 'node:fs'
const dir = 'packages/contracts/schemas'
mkdirSync(dir, { recursive: true })
for (const [name, schema] of Object.entries(schemas)) {
  writeFileSync(dir + '/' + name + '.v1.schema.json', JSON.stringify(schema, null, 2) + '\n')
}
