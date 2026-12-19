import { cpSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { spawnSync } from 'node:child_process'

import { discoverApps } from './apps.mjs'

const mode = process.argv[2]
const root = process.cwd()
const mini = join(root, 'miniprogram')
const stage = join(root, 'dist', 'native-wechat')
const configFile = join(root, 'project.config.json')
const config = JSON.parse(readFileSync(configFile))
if (config.compileType !== 'miniprogram' || config.miniprogramRoot !== 'miniprogram/') {
  throw new Error('Expected a native WeChat project with its own miniprogram/ directory')
}

function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === '.DS_Store') return []
    const path = join(directory, entry.name)
    if (entry.isSymbolicLink() || ['node_modules', 'miniprogram_npm', '.git', 'project.private.config.json'].includes(entry.name)) {
      throw new Error(`Unexpected packaged file: ${path}`)
    }
    if (!entry.isFile() && !entry.isDirectory()) throw new Error(`Unexpected file type: ${path}`)
    return entry.isDirectory() ? walk(path) : [path]
  })
}

const files = walk(mini)
function outputFile(path, source) {
  if (!path.startsWith(mini + sep) || !files.includes(path)) {
    throw new Error(`${source ?? mini}: Missing or external runtime file: ${path}；改为本应用 miniprogram/ 内的文件后重跑 check:package。`)
  }
}
const app = JSON.parse(readFileSync(join(mini, 'app.json')))
outputFile(join(mini, 'app.wxss'))
const appInfo = discoverApps().find(({ slug, kind }) => slug === basename(root) && kind === 'wechat')
if (!appInfo) throw new Error('Missing native project declaration: ' + basename(root))
if (appInfo.designThemes.length) outputFile(join(mini, 'styles/generated/design-tokens.wxss'))
for (const page of app.pages) {
  outputFile(join(mini, page + '.json'))
  outputFile(join(mini, page + '.wxml'))
}
for (const file of files) {
  if (/\.[jt]s$/.test(file)) {
    // Static ESM and CommonJS imports in the native app must resolve locally.
    for (const [, target] of readFileSync(file, 'utf8').matchAll(/(?:\bfrom\s+|\bimport\s+|\brequire\(\s*|\bimport\(\s*)['"]([^'"]+)['"]/g)) {
      if (!target.startsWith('.')) throw new Error(`Unexpected bare runtime import: ${target}`)
      const base = resolve(dirname(file), target)
      const match = [base, base + '.ts', base + '.js', base + '.json', join(base, 'index.ts'), join(base, 'index.js')]
        .find((candidate) => files.includes(candidate))
      outputFile(match ?? base, file)
    }
  }
  const localReference = (target) => outputFile(
    target.startsWith('/') ? resolve(mini, '.' + target) : resolve(dirname(file), target), file)
  if (file.endsWith('.wxss')) {
    for (const [, target] of readFileSync(file, 'utf8').matchAll(/@import\s+["']([^"']+)["']/g)) localReference(target)
  }
  if (file.endsWith('.wxml')) {
    const markup = readFileSync(file, 'utf8').replace(/<!--[^]*?-->/g, '')
    for (const [, target] of markup.matchAll(/<(?:import|include|wxs)(?=\s)[^>]*?\ssrc\s*=\s*["']([^"']+)["']/g)) localReference(target)
  }
}

if (mode === 'lint') {
  for (const file of [...files, ...walk(join(root, 'scripts')), ...walk(join(root, 'tests')), configFile]) {
    if (file.endsWith('.json')) JSON.parse(readFileSync(file, 'utf8'))
    if (/\.[cm]?js$/.test(file)) {
      const result = spawnSync(process.execPath, ['--check', file], { stdio: 'inherit' })
      if (result.status !== 0) process.exit(result.status ?? 1)
    }
  }
  console.log('Native JS/JSON syntax passed')
} else if (mode === 'build') {
  const companionEnv = {
    'running-of-the-day': 'ROTD_COMPANION_APP_ID',
    'marathon-pace': 'PACE_COMPANION_APP_ID'
  }[appInfo.slug]
  const companionAppId = companionEnv ? (process.env[companionEnv] ?? '') : ''
  if (companionAppId && (!/^wx[0-9a-f]{16}$/i.test(companionAppId) || companionAppId === config.appid ||
      companionAppId === process.env[companionEnv === 'ROTD_COMPANION_APP_ID' ? 'PACE_COMPANION_APP_ID' : 'ROTD_COMPANION_APP_ID'])) {
    throw new Error(companionEnv + ' 必须是对端有效且独立的 AppID；未改写现有构建。')
  }
  const companionFile = appInfo.slug === 'running-of-the-day' ? 'companion.ts' : 'companion.js'
  if (companionAppId) outputFile(join(mini, companionFile))
  rmSync(stage, { recursive: true, force: true })
  mkdirSync(stage, { recursive: true })
  for (const file of files) {
    const target = join(stage, 'miniprogram', relative(mini, file))
    mkdirSync(dirname(target), { recursive: true })
    cpSync(file, target)
  }
  cpSync(configFile, join(stage, 'project.config.json'))
  if (companionAppId) {
    const declaration = companionFile.endsWith('.ts') ? 'export default ' : 'module.exports = '
    writeFileSync(join(stage, 'miniprogram', companionFile), declaration + JSON.stringify({ appId: companionAppId }) + ';\n')
  }
  console.log(`Prepared dist/native-wechat (${files.length} runtime files; not a compiled WeChat package)`)
} else if (mode === 'check') {
  const size = files.reduce((sum, file) => sum + lstatSync(file).size, 0)
  const budget = appInfo.sourceBudgetBytes
  if (budget !== null && size > budget) throw new Error('源码包体 ' + size + ' bytes 超出 ' + budget + ' bytes；减少源资产后重跑 check:package（不等同微信编译包）。')
  console.log(`Native source: ${files.length} files, ${size} bytes` + (budget === null ? '' : ' / ' + budget + ' budget bytes'))
} else {
  throw new Error('Expected lint, build or check')
}
