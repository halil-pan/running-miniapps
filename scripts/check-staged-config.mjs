import { execFileSync } from 'node:child_process'

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' })
const files = git('diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z').split('\0').filter(Boolean)
let failed = false
for (const file of files) {
  if (/(^|\/)project\.private\.config\.json$/.test(file)) {
    console.error(`禁止提交私有配置：${file}`)
    failed = true
  }
  if (/^apps\/[^/]+\/project\.config\.json$/.test(file)) {
    try {
      if (JSON.parse(git('show', ':' + file)).appid !== 'touristappid') throw new Error()
    } catch {
      console.error(`公开配置必须使用 touristappid，且为有效 JSON：${file}`)
      failed = true
    }
  }
}
if (failed) process.exitCode = 1
