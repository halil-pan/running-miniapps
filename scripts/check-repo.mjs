import { spawnSync } from 'node:child_process'
import { lstatSync, realpathSync } from 'node:fs'
import { join, relative } from 'node:path'
import { designDeps, designTasks, discoverApps, fail, nativeTasks, readJson, repoRoot } from './apps.mjs'
import { verifyCatalog } from './catalog.mjs'

const fileIsPlain = (path) => lstatSync(path, { throwIfNoEntry: false })?.isFile()
const folderIsPlain = (path) => lstatSync(path, { throwIfNoEntry: false })?.isDirectory()

export function pnpmProjects(root) {
  const result = spawnSync('pnpm', ['-r', 'list', '--depth', '-1', '--json'], {
    cwd: root, encoding: 'utf8', timeout: 15000,
  })
  if (result.status !== 0) fail('pnpm-workspace.yaml', '无法取得 pnpm 的实际项目清单', '先使用锁定的 pnpm；运行 pnpm -r list --depth -1 --json 查看错误')
  return JSON.parse(result.stdout)
}

export function validateRepo(root = repoRoot, listProjects = pnpmProjects) {
  const apps = discoverApps(root)
  const miniapps = apps.filter((app) => app.kind === 'wechat')
  if (!miniapps.length) fail('apps/', '没有注册微信产品', '恢复至少一个独立微信项目')
  const actual = new Map(listProjects(root).map((project) => [relative(realpathSync(root), realpathSync(project.path)).replaceAll('\\', '/'), project.name]))
  for (const [dir, name] of actual) {
    if (dir.startsWith('apps/') && !apps.some(app => app.dir === dir && app.name === name)) fail(dir, '实际 pnpm 项目与应用声明不符', '核对包名与 apps/* 工作区规则')
  }
  for (const { dir, name, kind, manifest, designThemes } of apps) {
    const file = dir + '/package.json'
    if (actual.get(dir) !== name) fail(file, '工作区漏检该应用', '恢复 pnpm-workspace.yaml 的 apps/* 规则并移除排除项')
    if (kind !== 'wechat') continue
    const needsTokens = designThemes.length > 0
    for (const task of [...nativeTasks, ...(needsTokens ? designTasks : [])]) {
      if (typeof manifest.scripts?.[task] !== 'string' || !manifest.scripts[task].trim()) fail(file + '#' + task, '缺少必需脚本', '按能力声明补齐脚本与命令说明')
    }
    for (const name of designDeps) {
      if ((needsTokens ? manifest.devDependencies?.[name] !== 'workspace:*' : Object.hasOwn(manifest.devDependencies ?? {}, name)) ||
          ['dependencies', 'optionalDependencies', 'peerDependencies'].some(key => Object.hasOwn(manifest[key] ?? {}, name))) fail(file, '设计依赖和 designThemes 不一致', '消费 Token 时仅声明两项 workspace:* 开发依赖，否则移除')
    }
    const configPath = dir + '/project.config.json'
    if (!fileIsPlain(join(root, configPath))) fail(configPath, '缺少普通微信工程配置', '恢复公开项目模板')
    let config
    try { config = readJson(join(root, configPath)) } catch { fail(configPath, '微信配置不是有效 JSON', '修复公开项目模板') }
    if (config?.compileType !== 'miniprogram' || config?.miniprogramRoot !== 'miniprogram/' || config?.appid !== 'touristappid') fail(configPath, '微信工程根目录或公开 AppID 模板无效', '使用独立的 miniprogram/ 与 touristappid；真实身份保留本机')
    if (!folderIsPlain(join(root, dir, 'miniprogram')) || !fileIsPlain(join(root, dir, 'miniprogram/app.json'))) fail(dir + '/miniprogram/app.json', '不是独立微信小程序', '恢复普通 miniprogram/ 及 app.json')
  }
  const manifests = [...actual.keys()].map(dir => dir ? dir + '/package.json' : 'package.json')
  verifyCatalog(root, manifests)
  return { apps, miniapps }
}
