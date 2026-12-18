import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { discoverApps, repoRoot, readJson } from './apps.mjs'
import { diagnose } from './repo.mjs'
import { loadCatalog, verifyCatalog } from './catalog.mjs'

test('正常目录与实际命令同步', () => {
  verifyCatalog(repoRoot, ['package.json', ...discoverApps().map(({dir}) => dir + '/package.json')])
})

test('新增无说明脚本和过时实际串均被拒绝', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'running-help-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const catalog = loadCatalog()
  catalog.packages = { 'package.json': catalog.packages['package.json'] }
  catalog.standalone = {}
  const manifest = readJson(join(repoRoot, 'package.json'))
  const file = join(root, 'package.json')
  writeFileSync(file, JSON.stringify({scripts: {...manifest.scripts, surprise: 'node nope.mjs'}}))
  assert.throws(() => verifyCatalog(root, ['package.json'], catalog), /package.json#surprise.*修复/)
  writeFileSync(file, JSON.stringify({scripts: {...manifest.scripts, build: 'node different.mjs'}}))
  assert.throws(() => verifyCatalog(root, ['package.json'], catalog), /package.json#build.*修复/)
})

test('缺 Python 时只对需要它的产品失败且不读微信私有配置', () => {
  const pnpm = readJson(join(repoRoot, 'package.json')).packageManager.split('@')[1]
  const probe = (exe) => exe === 'pnpm' ? pnpm : null
  assert.equal(diagnose({apps: discoverApps().filter(a => a.slug === 'running-of-the-day'), probe}).ok, true)
  assert.equal(diagnose({apps: discoverApps(), probe}).ok, false)
  assert.equal(diagnose({apps: discoverApps(), probe: () => null}).checks.some(c => c.name === 'pnpm' && !c.ok), true)
})
