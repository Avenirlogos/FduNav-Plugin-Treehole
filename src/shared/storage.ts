import type {PluginClient} from '@host/plugin-sdk'

let values: Record<string, string> = Object.create(null)
let client: PluginClient
let pending = Promise.resolve()

export async function loadStorage(connection: PluginClient) {
    client = connection
    const next: Record<string, string> = Object.create(null)
    const keys = await client.storage.keys()
    const entries = await Promise.all(
        keys.map(async key => [key, await client.storage.get(key)] as const)
    )
    for (const [key, value] of entries) {
        if (typeof value === 'string') next[key] = value
        else if (value !== null && value !== undefined) next[key] = JSON.stringify(value)
    }
    values = next
}

export const storage = {
    getItem(key: string) { return Object.hasOwn(values, key) ? values[key] : null },
    setItem(key: string, value: string) {
        values[key] = value
        pending = pending.then(() => client.storage.set(key, value)).catch(() => {
            window.dispatchEvent(new Event('plugin-storage-failed'))
        })
    },
    removeItem(key: string) {
        delete values[key]
        pending = pending.then(() => client.storage.delete(key)).catch(() => {
            window.dispatchEvent(new Event('plugin-storage-failed'))
        })
    },
    clear() {
        values = Object.create(null)
        pending = pending.then(() => client.storage.clear()).catch(() => {
            window.dispatchEvent(new Event('plugin-storage-failed'))
        })
    }
}
