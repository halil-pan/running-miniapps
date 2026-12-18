import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const apps = ['running-of-the-day', 'marathon-pace']
const filter = process.argv[3]
const selected = filter ? apps.filter((app) => app === filter) : apps
const action = process.argv[2]
const tasks = {
  check: ['check:generated', 'lint', 'typecheck', 'test', 'check:package'],
  build: ['generate', 'build'],
  dev: ['generate', 'dev'],
  generate: ['generate'],
  'check:generated': ['check:generated'],
  lint: ['lint'],
  typecheck: ['typecheck'],
  test: ['test'],
}[action]
if (!tasks || !selected.length) throw new Error('Unknown workspace task or app')
for (const app of selected) {
  const manifest = JSON.parse(readFileSync(new URL(`../apps/${app}/package.json`, import.meta.url)))
  if (manifest.name !== `@running/${app}`) throw new Error(`Wrong package name: ${app}`)
  for (const task of tasks) {
    if (!manifest.scripts?.[task]?.trim()) throw new Error(`Missing required script: ${app}#${task}`)
  }
}
function run(tasksToRun) {
  const args = ['run', ...tasksToRun, '--cache=local:rw', ...selected.map((app) => `--filter=@running/${app}`)]
  if (tasksToRun.includes('check:generated')) args.push('--continue=always')
  const result = spawnSync('turbo', args, { stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}
if (action === 'check') {
  run(['check:generated'])
  run(tasks.slice(1))
} else {
  run([action])
}
