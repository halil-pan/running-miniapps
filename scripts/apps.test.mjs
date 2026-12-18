
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { discoverApps, selectMiniapps } from './apps.mjs'
import { discoverTokenThemes, renderTokens } from '../tooling/design-token-generator/generator.mjs'

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'running-discovery-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  mkdirSync(join(root, 'apps'))
  function add(slug, name = '@running/' + slug, config = {}) {
    const dir = join(root, 'apps', slug)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'package.json'), JSON.stringify({
      name, private: true, runningApp: {
        kind: 'wechat', label: slug, capabilities: ['测试'], designThemes: ['dark'], storageNamespace: slug + ':', ...config
      }
    }))
  }
  return { root, add }
}

test('应用清单、微信选择和设计生成共享发现：任意第三应用自动纳入', (t) => {
  const { root, add } = fixture(t)
  add('ocean-run'); add('runner-log'); add('third', '@running/third', { designThemes: [] })
  add('api', '@running/api', { kind: 'api', designThemes: [] })
  const apps = discoverApps(root)
  assert.deepEqual(selectMiniapps(apps).map(({slug}) => slug), ['ocean-run', 'runner-log', 'third'])
  assert.deepEqual(selectMiniapps(apps, 'third').map(({slug}) => slug), ['third'])
  assert.throws(() => selectMiniapps(apps, 'api'), /没有匹配/)
  const themes = discoverTokenThemes(root)
  assert.deepEqual(themes, { 'ocean-run': ['dark'], 'runner-log': ['dark'] })
  assert.match(renderTokens({values: {ink: '#555555'}}, 'ocean-run', themes), /--ink: #555555/)
  assert.throws(() => renderTokens({values: {ink: '#555555'}}, 'third', themes), /未知小程序/)
})

test('未声明、错误包名、重复名和非法路径均明确失败', (t) => {
  const { root, add } = fixture(t)
  const apps = join(root, 'apps')
  mkdirSync(join(apps, 'missing'))
  assert.throws(() => discoverApps(root), /apps\/missing\/package.json.*未注册/)
  rmSync(join(apps, 'missing'), {recursive: true})
  add('a'); add('b', '@running/a')
  assert.throws(() => discoverApps(root), /包名重复/)
  add('b', '@running/not-b')
  assert.throws(() => discoverApps(root), /包名或 private/)
  add('b', '@running/b', {storageNamespace: 'a:'})
  assert.throws(() => discoverApps(root), /存储命名空间.*重复/)
  add('b')
  symlinkSync(join(apps, 'a'), join(apps, 'escape'))
  assert.throws(() => discoverApps(root), /应用路径不合法/)
})
