import { lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const repoRoot = fileURLToPath(new URL('../', import.meta.url))
export const slugPattern = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/
export const designDeps = ['@running/design-tokens', '@running/design-token-generator']
export const nativeTasks = ['build', 'check', 'lint', 'typecheck', 'test', 'check:package']
export const designTasks = ['generate', 'dev', 'check:generated']
export const validationHint = '修复后运行 pnpm check:repo。'

export function fail(path, reason, fix) {
  throw new Error(path + '：' + reason + '。修复：' + fix + '。' + validationHint)
}

export function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'))
}

export function discoverApps(root = repoRoot) {
  const appsDir = join(realpathSync(root), 'apps')
  if (!lstatSync(appsDir, { throwIfNoEntry: false })?.isDirectory()) fail('apps/', '应用根目录缺失或不是普通目录', '恢复 apps/ 普通目录')
  const storage = new Set()
  const names = new Set()
  return readdirSync(appsDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, 'en')).flatMap((entry) => {
    const slug = entry.name
    if (slug === '.DS_Store' && entry.isFile()) return []
    const dir = 'apps/' + slug
    if (!slugPattern.test(slug) || !entry.isDirectory()) fail(dir, '应用路径不合法', '使用直接位于 apps/ 下的 kebab-case 普通目录，不用软链接')
    const file = dir + '/package.json'
    const path = join(root, file)
    if (!lstatSync(path, { throwIfNoEntry: false })?.isFile()) fail(file, '未注册应用', '添加普通 package.json 并定义 runningApp')
    let manifest
    try { manifest = readJson(path) } catch { fail(file, 'JSON 无法解析', '修正 JSON 语法') }
    if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) fail(file, '包清单必须是对象', '恢复 package.json 对象')
    if (names.has(manifest.name)) fail(file, '包名重复 ' + manifest.name, '使包名唯一并匹配目录')
    if (manifest.name !== '@running/' + slug || manifest.private !== true) fail(file, '包名或 private 标记错误', '使用 @running/' + slug + ' 和 private: true')
    names.add(manifest.name)
    const info = manifest.runningApp
    if (!info || !['wechat', 'api', 'admin'].includes(info.kind)) fail(file, '缺少应用能力或 kind 无效', '定义 runningApp.kind 为 wechat、api 或 admin')
    if (typeof info.label !== 'string' || !info.label.trim() || !Array.isArray(info.capabilities) || !info.capabilities.length || !info.capabilities.every((v) => typeof v === 'string' && v.trim()) || new Set(info.capabilities).size !== info.capabilities.length) fail(file, '显示名或能力声明无效', '填写 label 及不重复的 capabilities')
    const wechat = info.kind === 'wechat'
    const themes = info.designThemes ?? []
    if (!Array.isArray(themes) || ![[], ['dark'], ['light', 'dark']].some((allowed) => JSON.stringify(allowed) === JSON.stringify(themes)) ||
        (!wechat && themes.length)) fail(file, '设计主题声明无效', '使用 []、["dark"] 或 ["light","dark"]；非微信使用 []')
    if (wechat) {
      if (typeof info.storageNamespace !== 'string' || !/^[a-z][a-z0-9-]*:$/.test(info.storageNamespace) || storage.has(info.storageNamespace)) fail(file, '存储命名空间无效或重复', '为本产品声明唯一的前缀，例如 example:')
      storage.add(info.storageNamespace)
    }
    if (info.sourceBudgetBytes !== undefined && (!Number.isSafeInteger(info.sourceBudgetBytes) || info.sourceBudgetBytes < 1)) fail(file, '源码预算必须为正整数字节', '修复 sourceBudgetBytes 声明')
    if (info.python !== undefined && typeof info.python !== 'boolean') fail(file, 'python 能力必须为布尔值', '填写 true/false 或省略')
    return [{ slug, dir, name: manifest.name, kind: info.kind, label: info.label, capabilities: info.capabilities,
      designThemes: themes, storageNamespace: info.storageNamespace ?? null, python: info.python === true, sourceBudgetBytes: info.sourceBudgetBytes ?? null, manifest }]
  })
}

export function selectMiniapps(apps, slug) {
  const selected = apps.filter((app) => app.kind === 'wechat' && (!slug || app.slug === slug))
  if (!selected.length) throw new Error('没有匹配的小程序：' + (slug ?? '(全部)') + '；可用：' + apps.filter((app) => app.kind === 'wechat').map((app) => app.slug).join(', '))
  return selected
}
