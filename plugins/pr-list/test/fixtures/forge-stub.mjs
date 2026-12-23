// Stands in for gh and glab in the tests. Logs its arguments to STUB_LOG, fails
// `auth status` when STUB_AUTH is "fail", and answers a list command with STUB_OUT, or
// fails it when STUB_LIST is "fail".
import { appendFileSync } from 'node:fs'

const args = process.argv.slice(2)
if (process.env.STUB_LOG) appendFileSync(process.env.STUB_LOG, `${args.join(' ')}\n`)
if (args[0] === '--version') {
  console.log('stub 0.0.0')
} else if (args[0] === 'auth') {
  process.exit(process.env.STUB_AUTH === 'fail' ? 1 : 0)
} else if (args[1] === 'list' && process.env.STUB_LIST === 'fail') {
  console.error('could not reach the forge')
  process.exit(1)
} else if (args[1] === 'list') {
  console.log(process.env.STUB_OUT ?? '[]')
} else {
  process.exit(1)
}
