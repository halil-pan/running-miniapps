
import { mkdtempSync, mkdirSync, rmSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { discoverApps, readJson } from './apps.mjs'
import { scaffold } from './scaffold.mjs'

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(),'running-scaffold-'))
  t.after(() => rmSync(root,{recursive:true,force:true}))
  mkdirSync(join(root,'apps'))
  return root
}

test('预览不落盘，显式写入只创建新产品且不会覆盖', (t) => {
  const root = fixture(t)
  const preview = scaffold({root,slug:'local-third'})
  assert.deepEqual(readdirSync(join(root,'apps')),[])
  assert.equal(preview.written,false)
  const out = scaffold({root,slug:'local-third',write:true})
  assert.deepEqual(preview.files,out.files)
  assert.equal(discoverApps(root)[0].slug,'local-third')
  const file = join(root,'apps/local-third/project.config.json')
  assert.equal(readJson(file).appid,'touristappid')
  const baseline = readFileSync(file)
  assert.throws(() => scaffold({root,slug:'local-third',write:true}),/不会覆盖/)
  assert.deepEqual(readFileSync(file),baseline)
})

test('非法 slug、软链接和写入失败均不改原有文件', (t) => {
  const root = fixture(t)
  const apps = join(root,'apps')
  for (const slug of ['../escape','/tmp/path','nested/path','A','$bad','api','admin']) {
    assert.throws(() => scaffold({root,slug,write:true}),/kebab-case/)
  }
  symlinkSync(root,join(apps,'escape'))
  assert.throws(() => scaffold({root,slug:'escape',write:true}),/路径不合法|不会覆盖/)
  rmSync(join(apps,'escape'))
  const keep = join(root, 'outside.txt')
  writeFileSync(keep,'unchanged')
  assert.throws(() => scaffold({root,slug:'partial',write:true,writeFile:() => {throw new Error('simulated failure')}}),/simulated failure/)
  assert.deepEqual(readdirSync(apps),[])
  assert.equal(readFileSync(keep,'utf8'),'unchanged')
})
