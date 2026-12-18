import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync, rmSync, realpathSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { parseArgs } from 'node:util'
import { discoverApps, fail, repoRoot, slugPattern } from './apps.mjs'

export const templateDir = 'tooling/templates/wechat'
export const templateManifest = templateDir + '/template.json'

function filesAt(root, dir = '') {
  return readdirSync(join(root, dir), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, 'en')).flatMap(entry => {
    const path = dir ? dir + '/' + entry.name : entry.name
    if (entry.isDirectory()) return filesAt(root, path)
    if (!entry.isFile()) fail(path, '模板必须是普通文件或目录', '删除模板软链接或特殊文件')
    return [path]
  })
}

export function planTemplate(source) {
  if (!lstatSync(source, { throwIfNoEntry: false })?.isDirectory()) throw new Error('模板目录缺失或不安全。')
  const files = filesAt(source).map(file => ({ source: file, target: file === 'template.json' ? 'package.json' : file }))
  const manifest = files.find(f => f.source === 'template.json')
  if (!manifest || files.some(f => f.source === 'package.json')) throw new Error('模板文件清单不合法。')
  return files
}

export function scaffold({ root = repoRoot, source = join(repoRoot, templateDir), slug, write = false, writeFile = writeFileSync }) {
  if (!slugPattern.test(slug ?? '') || ['api', 'admin', 'node-modules'].includes(slug) || slug.length > 64) throw new Error('应用名必须为不超过 64 字符的 kebab-case；api、admin 与 node-modules 保留。')
  const registered = discoverApps(root)
  const target = join(realpathSync(root), 'apps', slug)
  if (lstatSync(target, { throwIfNoEntry: false }) || registered.some(a => a.slug === slug || a.name === '@running/' + slug || a.storageNamespace === slug + ':')) {
    throw new Error('apps/' + slug + ' 已存在或名称/命名空间冲突；不会覆盖任何文件。')
  }
  const files = planTemplate(source)
  if (write) {
    // mkdir 不带 recursive：竞争情况下绝不接管已有目录。
    mkdirSync(target)
    try {
      for (const file of files) {
        const dest = join(target, file.target)
        mkdirSync(dirname(dest), { recursive: true })
        writeFile(dest, readFileSync(join(source, file.source), 'utf8').replaceAll('__SLUG__', slug), { flag: 'wx' })
      }
    } catch (error) {
      rmSync(target, { recursive: true, force: true })
      throw error
    }
  }
  return { slug, directory: 'apps/' + slug, written: write, files: files.map(f => f.target) }
}

if (process.argv[1] && existsSync(process.argv[1]) && basename(process.argv[1]) === 'scaffold.mjs' && realpathSync(process.argv[1]) === realpathSync(new URL(import.meta.url))) {
  try {
    const { positionals: [slug, ...extra], values } = parseArgs({allowPositionals: true, options:{ 'dry-run': {type:'boolean'}, write: {type:'boolean'} }})
    if (!slug || extra.length || (values.write && values['dry-run'])) throw new Error('用法：pnpm new:app <slug> [--dry-run|--write]（默认预览）')
    const result = scaffold({ slug, write: values.write })
    console.log((result.written ? '已创建 ' : '仅预览 ') + result.directory + '\n' + result.files.map(file => '  ' + file).join('\n'))
    if (result.written) console.log('接下来先按 docs/new-app.md 核对产品配置，再更新锁文件、生成并验证；未执行安装、生成或发布。')
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
