
import {mkdtempSync,mkdirSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {verifyDocs} from './docs-check.mjs'

const skill = '.agents/skills/sample/SKILL.md'
const nav = '[根](../AGENTS.md) [命令](commands.md) [Skill](../'+skill+')'
function fixture(t) {
  const root=mkdtempSync(join(tmpdir(),'running-docs-check-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  const put=(name,content)=>{const file=join(root,name);mkdirSync(dirname(file),{recursive:true});writeFileSync(file,content)}
  put('AGENTS.md','[文档](docs/index.md)')
  put('README.md','[历史](docs/archive/history.md)')
  put('docs/index.md',nav)
  put('docs/commands.md','执行 '+String.fromCharCode(96)+'pnpm check:repo'+String.fromCharCode(96))
  put('docs/decisions/README.md','# ADR')
  put('docs/archive/history.md','[迁移前地址](gone.md)')
  put(skill,'---\nname: sample\ndescription: A sample skill.\n---\n# Sample')
  const verify=()=>verifyDocs(root,[],{catalog:{packages:{'package.json':{'check:repo':{}}}}})
  return {root,put,verify}
}

test('当前导航、Skill、命令正常；不递归历史断链',t=>{
  const {verify}=fixture(t)
  assert.equal(verify().skills,1)
})
test('报告当前文档本地断链及标题错误',t=>{
  const {put,verify}=fixture(t)
  put('docs/index.md',nav+'\n[断链](missing.md)')
  assert.throws(verify,/docs\/index.md.*本地链接无效.*missing.md.*复|docs\/index.md.*本地链接无效.*missing.md.*修复/)
  put('docs/index.md',nav+'\n[空标题](commands.md#not-a-heading)')
  assert.throws(verify,/章节不存在/)
})
test('失效命令、Skill 入口缺失或未登记均可发现',t=>{
  const {root,put,verify}=fixture(t)
  put('docs/commands.md','pnpm work:obsolete')
  assert.throws(verify,/docs\/commands.md.*命令引用失效.*work:obsolete/)
  put('docs/commands.md','pnpm check:repo')
  put('docs/index.md','[根](../AGENTS.md) [命令](commands.md)')
  assert.throws(verify,/开发 Skill 未登记/)
  put('docs/index.md',nav)
  rmSync(join(root,skill))
  assert.throws(verify,/sample\/SKILL.md.*入口不存在/)
})
test('迁移索引不能继续链接已移出仓库的验收报告',t=>{
  const {put,verify}=fixture(t)
  put('docs/migration-map.md','[旧报告](migration-verification.md)')
  assert.throws(verify,/migration-map\.md.*本地链接无效.*migration-verification\.md/)
})
