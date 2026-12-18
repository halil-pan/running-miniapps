import { spawnSync } from 'node:child_process'
import { lstatSync, realpathSync } from 'node:fs'
import { join, relative } from 'node:path'
import { designDeps, designTasks, discoverApps, fail, nativeTasks, readJson, repoRoot } from './apps.mjs'
import { loadCatalog, verifyCatalog, verifyManifest } from './catalog.mjs'
import { verifyDocs } from './docs-check.mjs'
import { planTemplate, templateDir } from './scaffold.mjs'

const fileIsPlain = (path) => lstatSync(path, { throwIfNoEntry: false })?.isFile()
const folderIsPlain = (path) => lstatSync(path, { throwIfNoEntry: false })?.isDirectory()

export function pnpmProjects(root) {
  const result = spawnSync('pnpm', ['-r', 'list', '--depth', '-1', '--json'], {
    cwd: root, encoding: 'utf8', timeout: 15000,
  })
  if (result.status !== 0) fail('pnpm-workspace.yaml', '无法取得 pnpm 的实际项目清单', '先使用锁定的 pnpm；运行 pnpm -r list --depth -1 --json 查看错误')
  return JSON.parse(result.stdout)
}

function validateTemplate(root, catalog) {
  const source = join(root, templateDir)
  let plan
  try { plan = planTemplate(source) } catch (error) { fail(templateDir, error.message, '恢复无软链接的模板目录和清单') }
  const files = new Set(plan.map(({ target }) => target))
  const requireFile = (file) => {
    if (!files.has(file)) fail(templateDir + '/' + file, '模板缺少必需文件', '恢复微信模板接入层的原文件')
  }
  for (const file of ['.gitignore', 'AGENTS.md', 'README.md', 'project.config.json', 'tsconfig.json',
    'miniprogram/app.js', 'miniprogram/app.json', 'miniprogram/app.wxss']) requireFile(file)
  if (![...files].some((file) => /^tests\/.+\.test\.cjs$/.test(file))) fail(templateDir + '/tests', '模板未提供独立测试', '恢复随模板创建的原生用例')
  for (const file of files) {
    if (/(?:^|\/)(?:project\.private\.config\.json|node_modules|miniprogram_npm|dist|\.local)(?:\/|$)/.test(file) ||
        file.startsWith('miniprogram/styles/generated/')) fail(templateDir + '/' + file, '模板中不允许私有或生成文件', '保留公开模板和源文件，在新应用中显式生成')
  }
  const manifest = readJson(join(source, 'template.json'))
  const info = manifest.runningApp
  if (manifest.name !== '@running/__SLUG__' || manifest.private !== true || info?.kind !== 'wechat' ||
      info.storageNamespace !== '__SLUG__:' || !Number.isSafeInteger(info.sourceBudgetBytes) || info.sourceBudgetBytes < 1 ||
      !info.commandProfile || JSON.stringify(info.designThemes) !== '["dark"]' ||
      !designDeps.every((dependency) => manifest.devDependencies?.[dependency] === 'workspace:*')) {
    fail(templateDir + '/template.json', '模板应用身份、预算或能力声明不符', '使用独立 slug、正整数预算、默认深色和生成依赖')
  }
  for (const task of [...nativeTasks, ...designTasks]) {
    if (typeof manifest.scripts?.[task] !== 'string' || !manifest.scripts[task].trim()) fail(templateDir + '/template.json#' + task, '模板缺少必需脚本', '恢复模板脚本和对应命令说明')
  }
  // 使用与实际生成应用一致的 slug 替换及命令 profile 合同，不需要写入一项临时产品。
  const slug = 'coverage-fixture'
  verifyManifest('apps/' + slug + '/package.json', JSON.parse(JSON.stringify(manifest).replaceAll('__SLUG__', slug)), catalog)
  const config = readJson(join(source, 'project.config.json'))
  if (config?.appid !== 'touristappid' || config?.compileType !== 'miniprogram' || config?.miniprogramRoot !== 'miniprogram/') fail(templateDir + '/project.config.json', '模板微信配置不独立或未使用占位 AppID', '恢复公开配置模板，不提交真实 AppID')
  const { pages } = readJson(join(source, 'miniprogram/app.json'))
  if (!Array.isArray(pages) || !pages.length) fail(templateDir + '/miniprogram/app.json', '模板缺少首页', '声明本模板内的首页')
  for (const page of pages) {
    if (typeof page !== 'string' || !/^pages(?:\/[a-zA-Z0-9_-]+){2,}$/.test(page)) fail(templateDir + '/miniprogram/app.json', '模板页面路径不在 pages/ 内', '声明本模板内的首页')
    for (const ext of ['.json', '.js', '.wxml', '.wxss']) requireFile('miniprogram/' + page + ext)
  }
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
  const catalog = loadCatalog(root)
  verifyCatalog(root, manifests, catalog)
  validateTemplate(root, catalog)
  verifyDocs(root, apps)
  return { apps, miniapps }
}
