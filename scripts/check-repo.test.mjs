import { mkdtempSync, readFileSync, writeFileSync, cpSync, mkdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { discoverApps, readJson, repoRoot } from './apps.mjs'
import { validateRepo } from './check-repo.mjs'
import { scaffold } from './scaffold.mjs'
import { runTokens, sourcePath } from '../tooling/design-token-generator/generator.mjs'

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
  cpSync(join(repoRoot, 'tooling/templates'), join(root, 'tooling/templates'), { recursive: true })
  for (const path of ['AGENTS.md', 'README.md', 'LICENSE', '.node-version', 'docs', '.agents', 'scripts/apps.mjs', 'packages/design-tokens/tokens.json']) cpSync(join(repoRoot,path), join(root,path), {recursive:true})
  for (const {dir} of discoverApps()) {
    for (const path of ['AGENTS.md', 'README.md', 'LICENSE', 'docs']) cpSync(join(repoRoot,dir,path),join(root,dir,path),{recursive:true})
    cpSync(join(repoRoot,dir,'miniprogram'),join(root,dir,'miniprogram'),{recursive:true})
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
  const cli = ['scripts/apps.mjs','scripts/catalog.mjs','scripts/check-repo.mjs','scripts/check-repo-cli.mjs','scripts/docs-check.mjs','scripts/scaffold.mjs']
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


test('模板约束：缺页面、私有配置、过期命令均拦截', (t) => {
  const root = fixture(t)
  const template = join(root, 'tooling/templates/wechat')
  const page = join(template, 'miniprogram/pages/index/index.wxml')
  const content = readFileSync(page)
  rmSync(page)
  assert.throws(() => validateRepo(root), /tooling\/templates\/wechat.*index\.wxml.*模板缺少.*pnpm check:repo/)
  writeFileSync(page, content)
  const privateFile = join(template, 'project.private.config.json')
  writeFileSync(privateFile, '{}')
  assert.throws(() => validateRepo(root), /private\.config.*模板中不允许.*pnpm check:repo/)
  rmSync(privateFile)
  const manifest = join(template, 'template.json')
  const m = readJson(manifest)
  m.scripts.build += ' --obsolete'
  writeFileSync(manifest, JSON.stringify(m))
  assert.throws(() => validateRepo(root), /coverage-fixture\/package\.json#build.*不一致.*pnpm check:repo/)
})

test('共享规则：漂移不写回、合法浅色例外通过、模板使用默认且跨应用引用失败', (t) => {
  const root = fixture(t)
  mkdirSync(join(root, sourcePath, '..'), { recursive: true })
  cpSync(join(repoRoot, sourcePath), join(root, sourcePath))
  cpSync(join(repoRoot, 'scripts/apps.mjs'), join(root, 'scripts/apps.mjs'))
  scaffold({ root, slug: 'coverage-fixture', write: true })
  assert.equal(validateRepo(root).miniapps.length, 3)
  for (const app of discoverApps(root)) {
    runTokens({ root, app: app.slug })
    assert.equal(runTokens({ root, app: app.slug, check: true }), false)
  }
  const out = (slug) => join(root, 'apps', slug, 'miniprogram/styles/generated/design-tokens.wxss')
  assert.match(readFileSync(out('marathon-pace'), 'utf8'), /--ink: #161e27;[^]*prefers-color-scheme: dark/)
  assert.doesNotMatch(readFileSync(out('running-of-the-day'), 'utf8'), /prefers-color-scheme/)
  assert.doesNotMatch(readFileSync(out('coverage-fixture'), 'utf8'), /#161e27|prefers-color-scheme/)
  const file = out('coverage-fixture')
  const correct = readFileSync(file)
  writeFileSync(file, 'hand edit')
  assert.throws(() => runTokens({ root, app: 'coverage-fixture', check: true }), /生成物不一致.*不同/)
  assert.equal(readFileSync(file, 'utf8'), 'hand edit')
  assert.equal(runTokens({ root, app: 'coverage-fixture' }), true)
  assert.deepEqual(readFileSync(file), correct)
  assert.equal(runTokens({ root, app: 'coverage-fixture' }), false)
  const dir = join(root, 'apps/coverage-fixture')
  const native = (expected, usage) => {
    const r = spawnSync(process.execPath, [join(root, 'scripts/native-project.mjs'), 'check'], {cwd:dir,encoding:'utf8'})
    assert.equal(r.status, expected, r.stderr)
    if (usage) assert.match(r.stderr, usage)
  }
  native(0)
  // Target exists, but belongs to a different product. Neither static WXML nor JS imports may reach it.
  writeFileSync(join(root, 'apps/marathon-pace/miniprogram/external.wxml'), '<view />')
  const page = join(dir, 'miniprogram/pages/index/index.wxml')
  const original = readFileSync(page)
  writeFileSync(page, '<include src="../../../../marathon-pace/miniprogram/external.wxml" />')
  native(1, /index\.wxml.*external runtime file.*marathon-pace.*check:package/)
  writeFileSync(page, original)
  writeFileSync(join(root, 'apps/marathon-pace/miniprogram/external.js'), 'module.exports = {}')
  writeFileSync(join(dir, 'miniprogram/app.js'), 'require("../../marathon-pace/miniprogram/external.js")')
  native(1, /app\.js.*external runtime file.*marathon-pace.*check:package/)
})
