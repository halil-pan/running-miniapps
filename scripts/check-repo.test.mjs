import { mkdtempSync, writeFileSync, cpSync, mkdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { discoverApps, readJson, repoRoot } from './apps.mjs'
import { validateRepo } from './check-repo.mjs'

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'running-repo-check-'))
  t.after(() => rmSync(root, {recursive: true, force: true}))
  for (const file of ['package.json', 'pnpm-workspace.yaml', 'scripts/command-catalog.json']) {
    mkdirSync(join(root, file, '..'), { recursive: true })
    cpSync(join(repoRoot, file), join(root, file))
  }
  const catalog = readJson(join(root, 'scripts/command-catalog.json'))
  const files = [...new Set([...Object.keys(catalog.packages), ...Object.keys(catalog.standalone), 'packages/design-tokens/package.json'])]
  for (const file of files) {
    mkdirSync(join(root, file, '..'), { recursive: true })
    cpSync(join(repoRoot, file), join(root, file))
  }
  for (const {dir} of discoverApps()) {
    mkdirSync(join(root,dir,'miniprogram'),{recursive:true})
    for (const file of ['project.config.json','miniprogram/app.json']) cpSync(join(repoRoot,dir,file),join(root,dir,file))
  }
  return root
}

test('pnpm 实际覆盖两个应用，失去 glob 则拒绝', (t) => {
  const root = fixture(t)
  assert.equal(validateRepo(root).miniapps.length, 2)
  writeFileSync(join(root,'pnpm-workspace.yaml'), 'packages:\n  - apps/marathon-pace\n  - packages/*\n  - tooling/*\n')
  assert.throws(() => validateRepo(root), /apps\/running-of-the-day\/package.json.*漏检/)
})

test('缺应用注册、缺脚本和过期命令目录均非零，提供复验', (t) => {
  const root = fixture(t)
  const cli = ['scripts/apps.mjs','scripts/catalog.mjs','scripts/check-repo.mjs','scripts/check-repo-cli.mjs']
  for (const f of cli) cpSync(join(repoRoot,f), join(root,f))
  const go = (expected) => {
    const r = spawnSync(process.execPath, [join(root,'scripts/check-repo-cli.mjs')], {cwd:root,encoding:'utf8'})
    assert.equal(r.status,1,r.stderr)
    assert.match(r.stderr,expected)
    assert.match(r.stderr,/修复.*pnpm check:repo/)
  }
  const dir = join(root,'apps/new-unregistered')
  mkdirSync(dir)
  go(/new-unregistered.*未注册/)
  rmSync(dir,{recursive:true})
  const f = join(root,'apps/marathon-pace/package.json')
  const m = readJson(f)
  delete m.scripts.lint
  writeFileSync(f,JSON.stringify(m))
  go(/marathon-pace\/package.json#lint.*缺少/)
  m.scripts.lint = 'echo changed'
  writeFileSync(f,JSON.stringify(m))
  go(/marathon-pace\/package.json#lint.*不一致/)
})
