import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
const path = '.env'
let value = readFileSync(existsSync(path) ? path : '.env.example', 'utf8')
for (const key of ['POSTGRES_PASSWORD', 'NEXTAUTH_SECRET']) {
  const pattern = new RegExp(`^${key}=(?:""|'')?$`, 'm')
  value = value.replace(pattern, `${key}=${randomBytes(32).toString('hex')}`)
}
writeFileSync(path, value, { mode: 0o600 })
console.log('Local configuration ready. Existing values preserved.')
