import { validateRepo } from './check-repo.mjs'

try {
  const { miniapps } = validateRepo()
  console.log('Repo structure & command contracts passed: ' + miniapps.map(({slug}) => slug).join(', '))
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
