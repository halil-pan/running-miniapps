import { lstatSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fail, readJson, repoRoot } from './apps.mjs'

export function loadCatalog(root = repoRoot) {
  return readJson(join(root, 'scripts/command-catalog.json'))
}

export function command(catalog, name, file = 'package.json', manifest) {
  const entries = catalogEntries(catalog, file, manifest)
  const entry = Object.hasOwn(entries, name) ? entries[name] : null
  return entry ?? (file === 'package.json' && Object.hasOwn(catalog.standalone, name) ? catalog.standalone[name] : null)
}

export function catalogEntries(catalog, file, manifest) {
  const direct = Object.hasOwn(catalog.packages, file) ? catalog.packages[file] : {}
  const profile = manifest?.runningApp?.commandProfile
  if (!profile) return direct
  if (!Object.hasOwn(catalog.profiles ?? {}, profile)) fail(file, '命令说明方案未注册', '引用命令目录中的 profile 或使用独立条目')
  const slug = dirname(file).split('/').at(-1)
  const defaults = JSON.parse(JSON.stringify(catalog.profiles[profile]).replaceAll('__SLUG__', slug))
  return { ...defaults, ...direct }
}

export function verifyCatalog(root, files, catalog = loadCatalog(root)) {
  if (catalog.schemaVersion !== 1) fail('scripts/command-catalog.json', '命令目录版本错误', '使用 schemaVersion: 1')
  for (const file of [...new Set([...files, ...Object.keys(catalog.packages)])].sort()) {
    const path = join(root, file)
    if (!lstatSync(path, { throwIfNoEntry: false })?.isFile()) fail(file, '命令目录引用不存在的 package.json', '修复相应目录条目')
    const manifest = readJson(path)
    verifyManifest(file, manifest, catalog)
  }
  for (const [file, entry] of Object.entries(catalog.standalone)) {
    if (!lstatSync(join(root, file), { throwIfNoEntry: false })?.isFile()) fail(file, '维护入口不存在', '更新或移除命令目录引用')
    if (entry.commandRef) {
      if (!command(catalog, entry.commandRef.script, entry.commandRef.package)?.script) fail(file, '命令引用失效', '引用有效命令条目')
    } else validateEntry(entry, file)
  }
}

export function verifyManifest(file, manifest, catalog) {
  const scripts = manifest.scripts ?? {}
  const notes = catalogEntries(catalog, file, manifest)
  for (const name of new Set([...Object.keys(scripts), ...Object.keys(notes)])) {
    const entry = Object.hasOwn(notes, name) ? notes[name] : null
    if (!entry || scripts[name] !== entry.script) fail(file + '#' + name, '实际脚本与命令说明不一致', '同步 scripts/command-catalog.json 中的执行串和说明')
    validateEntry(entry, file + '#' + name, dirname(file))
  }
}

function validateEntry(entry, file, cwd) {
  if (!['summary', 'cwd', 'usage', 'recovery', 'verify'].every((key) => typeof entry[key] === 'string' && entry[key].trim()) ||
      !['prerequisites', 'args', 'reads', 'writes'].every((key) => Array.isArray(entry[key]) && entry[key].every((item) => typeof item === 'string' && item.trim())) ||
      (cwd && entry.cwd !== cwd)) fail(file, '命令说明不完整或工作目录错误', '核对目录条目的用途、参数、读写、修复及复验')
}
