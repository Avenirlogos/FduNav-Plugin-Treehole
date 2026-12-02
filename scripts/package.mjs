import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {fileURLToPath} from 'node:url'
import {dirname, join} from 'node:path'
import {readdir} from 'node:fs/promises'

const run = promisify(execFile)
const root = dirname(fileURLToPath(import.meta.url))
const dist = join(root, '..', 'dist')
const output = join(root, '..', 'package.zip')
const entries = await readdir(dist)
if (!entries.length) throw new Error('构建目录为空。')
if (process.platform === 'win32') {
    await run('tar.exe', ['-a', '-c', '-f', output, '-C', dist, ...entries])
} else {
    await run('zip', ['-r', output, ...entries], {cwd: dist})
}
console.log(`Created ${output}`)
