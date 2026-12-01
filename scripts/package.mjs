import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {fileURLToPath} from 'node:url'
import {dirname, join} from 'node:path'

const run = promisify(execFile)
const root = dirname(fileURLToPath(import.meta.url))
const dist = join(root, '..', 'dist')
const output = join(root, '..', 'package.zip')
if (process.platform === 'win32') {
    await run('tar.exe', ['-a', '-c', '-f', output, '-C', dist, '.'])
} else {
    await run('zip', ['-r', output, '.'], {cwd: dist})
}
console.log(`Created ${output}`)
