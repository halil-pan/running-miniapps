
import { lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fail } from './apps.mjs'
import { loadCatalog } from './catalog.mjs'

const stat = path => lstatSync(path, {throwIfNoEntry:false})
const normalized = path => path.split(sep).join('/')
const historic = path => /^(?:docs\/(?:archive|evidence)(?:\/|$)|docs\/migration-(?:map|verification)\.md$|apps\/[^/]+\/docs\/(?:archive|evidence|prototype|decisions)(?:\/|$)|apps\/[^/]+\/docs\/(?:native-wechat-plan\.md|release\/issue-\d+-validation\.md)$)/.test(path)
const headingId = heading => heading.normalize('NFC').toLowerCase()
  .replace(/[^\p{L}\p{N}\p{M} _-]/gu,'').trim().replaceAll(' ','-')
const pnpmBuiltin = new Set(['install','exec','why','list','dlx','fetch','store'])

export function verifyDocs(root, apps, { catalog = loadCatalog(root) } = {}) {
  root = realpathSync(root)
  const mustRead = new Set(['AGENTS.md','README.md','docs/index.md','docs/commands.md','docs/decisions/README.md'])
  for (const {dir,kind} of apps) if (kind === 'wechat') { mustRead.add(dir + '/AGENTS.md'); mustRead.add(dir + '/README.md') }
  const repeated = new Set()
  const navFile = 'docs/index.md'
  function markdown(path) {
    if (!stat(join(root,path))?.isFile()) fail(path,'当前入口不存在或不是普通文件','恢复此入口或更新导航')
    return readFileSync(join(root,path),'utf8')
  }
  for (const file of mustRead) markdown(file)
  function skillsAt() {
    const dir = '.agents/skills'
    if (!stat(join(root,dir))?.isDirectory()) fail(dir,'开发 Skill 目录缺失或不是普通目录','恢复仓库级 Skill 目录')
    const entries = readdirSync(join(root,dir), {withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name,'en'))
    return entries.filter(e=>!e.name.startsWith('.')).map(entry => {
      const file = dir + '/' + entry.name + '/SKILL.md'
      if (!entry.isDirectory()) fail(file,'Skill 必须为独立普通目录','修复 Skill 布局')
      const head = markdown(file).match(/^---\r?\n([\s\S]+?)\r?\n---(?:\r?\n|$)/)?.[1]
      if (!head || !head.split(/\r?\n/).includes('name: ' + entry.name) || !/^description:\s+\S/m.test(head)) fail(file,'Skill 前置声明缺失或名称不匹配','修复 name、description 和 front matter')
      return file
    })
  }
  const skills = skillsAt()
  const navigation = new Set()
  function resolveLink(link, doc) {
    let ref, anchor
    try { [ref, anchor] = link.split('#').map(decodeURIComponent) }
    catch { fail(doc,'链接编码无效：' + link,'修正 URL 编码') }
    const absolute = ref.startsWith('/') ? resolve(root,'.'+ref) : ref ? resolve(root,dirname(doc),ref) : join(root,doc)
    const name = normalized(relative(root,absolute))
    if (name === '..' || name.startsWith('../') || !stat(absolute)) fail(doc,'本地链接无效：' + link,'修复链接路径或恢复目标')
    let physical
    try { physical = relative(root,realpathSync(absolute)) }
    catch { fail(doc,'本地链接目标无法解析：' + link,'恢复普通文件或目录') }
    if (physical === '..' || physical.startsWith('..' + sep)) fail(doc,'链接指向仓库外：' + link,'链接到仓库内的普通文档')
    if (doc === navFile) navigation.add(name)
    if (anchor && name.endsWith('.md') && !historic(name)) {
      const seen = new Map()
      const ids = readFileSync(absolute,'utf8').split(/\r?\n/).flatMap(line => {
        const match=line.match(/^#{1,6} +(.+?) *#*$/)
        if (!match) return []
        const id=headingId(match[1])
        const count=seen.get(id)??0
        seen.set(id,count+1)
        return [count ? id + '-' + count : id]
      })
      if (!ids.includes(anchor)) fail(doc,'文档章节不存在：' + link,'用实际 Markdown 标题链接')
    }
    if (name.endsWith('.md') && !historic(name)) inspect(name)
  }
  function inspect(doc) {
    if (repeated.has(doc)) return
    repeated.add(doc)
    const body = markdown(doc)
    for (const [, raw] of body.matchAll(/!?\[[^\]\n]*\]\(\s*(<[^>\n]+>|[^)\s]+)(?:\s+"[^"\n]*")?\s*\)/g)) {
      const target = raw.replace(/^<|>$/g,'')
      if (!/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(target)) resolveLink(target, doc)
    }
    // Contract for runnable examples: inline backtick, fenced-line start, or shell chain.
    for (const match of body.matchAll(/(?:^|[\x60;&|]\s*)pnpm +(?:--silent +)?(?:run +)?([a-z][\w:-]*)\b/gm)) {
      const name = match[1]
      if (pnpmBuiltin.has(name) || Object.hasOwn(catalog.packages['package.json'] ?? {},name)) continue
      const app = apps.find(({dir})=>doc.startsWith(dir+'/'))
      if (app && Object.hasOwn(app.manifest.scripts ?? {},name)) continue
      fail(doc,'命令引用失效：pnpm ' + name,'使用实际 package script，或改为正确的应用限定命令')
    }
  }
  const topDocs = readdirSync(join(root,'docs'),{withFileTypes:true}).filter(e=>e.isFile() && e.name.endsWith('.md')).map(e=>'docs/'+e.name)
  for (const file of [...mustRead, ...topDocs, ...skills]) if (!historic(file)) inspect(file)
  for (const skill of skills) if (!navigation.has(skill)) fail(navFile,'开发 Skill 未登记：' + skill,'在任务导航链接当前 Skill')
  for (const entry of ['AGENTS.md','docs/commands.md']) if (!navigation.has(entry)) fail(navFile,'缺少当前入口：' + entry,'恢复导航链接')
  return { docs: repeated.size, skills: skills.length }
}
