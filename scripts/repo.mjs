import { spawnSync } from 'node:child_process'
import { lstatSync, readFileSync, realpathSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { discoverApps, readJson, repoRoot, selectMiniapps } from './apps.mjs'
import { command, loadCatalog } from './catalog.mjs'

const tools = ['node', 'pnpm', 'python3', 'DevTools CLI']
const usualDevTools = process.platform === 'darwin'
  ? '/Applications/wechatwebdevtools.app/Contents/MacOS/cli'
  : process.platform === 'win32' ? 'cli.bat' : 'wechat-devtools'
const plainFile = (file) => lstatSync(file, { throwIfNoEntry: false })?.isFile() ?? false

function version(exe) {
  const result = spawnSync(exe, ['--version'], { encoding: 'utf8', timeout: 5000 })
  if (result.status === 0) return (result.stdout || result.stderr || '').match(/\d+\.\d+\.\d+/)?.[0] ?? null
  return null
}

export function diagnose({ root = repoRoot, apps, probe = version, nodeVersion = process.versions.node, devtools = process.env.WECHAT_DEVTOOLS_CLI ?? usualDevTools }) {
  const nodeExpected = readFileSync(join(root, '.node-version'), 'utf8').trim()
  const pnpmExpected = readJson(join(root, 'package.json')).packageManager.split('@')[1]
  const pnpm = probe('pnpm')
  const needPython = apps.some(({ python }) => python)
  const python = probe('python3')
  const extra = plainFile(devtools) || (process.env.PATH ?? '').split(process.platform === 'win32' ? ';' : ':').filter(Boolean).some(path => plainFile(join(path, devtools)))
  const checks = [
    { name: tools[0], required: true, ok: nodeVersion === nodeExpected, version: nodeVersion, fix: '按 .node-version 安装或切换 Node ' + nodeExpected },
    { name: tools[1], required: true, ok: pnpm === pnpmExpected, version: pnpm, fix: '按根 packageManager 启用 pnpm ' + pnpmExpected },
    { name: tools[2], required: needPython, ok: python?.startsWith('3.') ?? false, version: python, fix: '安装 Python 3；严格复现 CI 时使用工作流锁定版本' },
    { name: tools[3], required: false, ok: extra, fix: '若需模拟器验证，安装微信开发者工具并配置 CLI；这只是文件可用性检查' },
    ...apps.map(({ slug, dir }) => ({
      name: slug + ' 本机微信配置文件', required: false,
      ok: plainFile(join(root, dir, 'project.private.config.json')),
      fix: '如需真机或上传，按发布文档核对本机 AppID 与权限；此处仅检查私有配置文件是否存在'
    }))
  ]
  return { ok: !checks.some(entry => entry.required && !entry.ok), checks }
}

function emit(value, json) {
  if (json) console.log(JSON.stringify(value, null, 2))
  else if (value.apps) for (const app of value.apps) console.log(app.slug + ' [' + app.kind + '] ' + app.label + '：' + app.capabilities.join('、'))
  else if (value.checks) for (const entry of value.checks) console.log((entry.ok ? 'OK' : entry.required ? 'FAIL' : 'OPTIONAL') + ' ' + entry.name + (entry.version ? ': ' + entry.version : '') + (entry.ok ? '' : '；' + entry.fix))
  else if (value.commands) for (const [name, entry] of Object.entries(value.commands)) console.log(name + '  ' + entry.summary)
  else for (const [key, field] of Object.entries(value)) console.log(key + ': ' + (Array.isArray(field) ? field.join('；') : field))
}

export function main(args = process.argv.slice(2)) {
  const { values, positionals } = parseArgs({
    args, options: { json: { type: 'boolean' } }, allowPositionals: true,
  })
  const [operation, word, name, ...extra] = positionals
  const invalid = () => { throw new Error('用法：pnpm run help [命令|应用目录 命令|维护脚本路径]、pnpm apps、pnpm run doctor [应用目录]；均可加 --json') }
  if (extra.length) invalid()
  const apps = discoverApps()
  if (operation === 'apps' && !word) return emit({ apps: apps.map(({ manifest: _manifest, ...app }) => app) }, values.json)
  if (operation === 'doctor' && !name) {
    const result = diagnose({ apps: selectMiniapps(apps, word) })
    if (!result.ok) process.exitCode = 1
    return emit(result, values.json)
  }
  if (operation !== 'help') invalid()
  const catalog = loadCatalog()
  if (!word) return emit({ commands: catalog.packages['package.json'] }, values.json)
  const selected = name ? apps.find((app) => app.slug === word) : null
  if (name && !selected) throw new Error('未知应用：' + word + '；运行 pnpm apps 查找有效应用')
  const file = selected ? selected.dir + '/package.json' : 'package.json'
  let entry = command(catalog, name ?? word, file, selected?.manifest)
  if (entry?.commandRef) entry = command(catalog, entry.commandRef.script, entry.commandRef.package)
  if (!entry) throw new Error('未知命令：' + [word, name].filter(Boolean).join(' ') + '；运行 pnpm run help 或 pnpm apps 查找有效命令和应用')
  emit(entry, values.json)
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(new URL(import.meta.url))) {
  try { main() } catch (error) { console.error(error.message); process.exitCode = 1 }
}
