import { validateRepo } from './check-repo.mjs'
import { spawnSync } from 'node:child_process'
import { discoverApps, fail, selectMiniapps } from './apps.mjs'

const actions = new Set(['check', 'build', 'dev', 'generate', 'check:generated', 'lint', 'typecheck', 'test'])
const designOnly = new Set(['dev', 'generate', 'check:generated'])

function main() {
  const [action, filter, ...extra] = process.argv.slice(2)
  if (!actions.has(action) || extra.length) throw new Error('用法：node scripts/workspace.mjs <' + [...actions].join('|') + '> [应用目录名]')
  const apps = selectMiniapps(action === 'check' ? validateRepo().apps : discoverApps(), filter)
  const tokenApps = apps.filter((app) => app.designThemes.length)
  function run(tasks, selected = apps) {
    if (!selected.length) return
    for (const { dir, manifest } of selected) {
      for (const task of tasks) {
        if (typeof manifest.scripts?.[task] !== 'string' || !manifest.scripts[task].trim()) fail(dir + '/package.json', '缺少脚本 ' + task, '补齐该能力的 package scripts')
      }
    }
    const args = ['run', ...tasks, '--cache=local:rw', ...selected.map((app) => '--filter=' + app.name)]
    if (tasks.includes('check:generated')) args.push('--continue=always')
    const result = spawnSync('turbo', args, { stdio: 'inherit' })
    if (result.error) throw result.error
    if (result.status !== 0) process.exit(result.status ?? 1)
  }
  if (action === 'check') {
    run(['check:generated'], tokenApps)
    run(['lint', 'typecheck', 'test', 'check:package'])
  } else if (designOnly.has(action)) {
    if (!tokenApps.length) console.log('选中应用不消费共享设计变量，无需 ' + action)
    run([action], tokenApps)
  } else {
    run([action])
  }
}

try { main() } catch (error) { console.error(error.message); process.exitCode = 1 }
