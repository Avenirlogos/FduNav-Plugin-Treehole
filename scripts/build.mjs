import {copyFile, cp, access} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {dirname, join, resolve} from 'node:path'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const candidates = [
    process.env.FDUNAV_HOST,
    resolve(root, '../FduNav-Desktop'),
    resolve(root, '../FduNav-Desktop-main'),
    resolve(root, '../FduNav-Desktop-main/FduNav-Desktop-main')
].filter(Boolean)
let host
for (const candidate of candidates) {
    try {
        await access(join(candidate, 'src/plugin-sdk'))
        host = candidate
        break
    } catch {}
}
if (!host) throw new Error('找不到 FduNav 宿主源码。请设置 FDUNAV_HOST 环境变量。')
const require = createRequire(import.meta.url)
const modulePaths = [join(host, 'node_modules'), join(root, 'node_modules')]
const {build} = await import(pathToFileURL(require.resolve('vite', {paths: modulePaths})).href)
const {default: react} = await import(pathToFileURL(require.resolve('@vitejs/plugin-react', {paths: modulePaths})).href)

await build({
    configFile: false,
    root,
    base: './',
    plugins: [react()],
    resolve: {
        alias: {
            '@host': join(host, 'src'),
            react: join(host, 'node_modules/react'),
            'react-dom': join(host, 'node_modules/react-dom')
        }
    },
    build: {
        outDir: join(root, 'dist'),
        emptyOutDir: true
    }
})
await copyFile(join(root, 'plugin.json'), join(root, 'dist/plugin.json'))
await copyFile(join(root, 'LICENSE'), join(root, 'dist/LICENSE'))
await cp(join(root, 'resources/treehole-encoder'), join(root, 'dist/treehole-encoder'), {recursive: true})
await cp(join(root, 'resources/treehole-emojis'), join(root, 'dist/treehole-emojis'), {recursive: true})
