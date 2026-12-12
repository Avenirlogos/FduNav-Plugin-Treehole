import type {ForumPost} from './shared/treehole'
import type {TreeholeResearchAPI} from './treehole-local-score'

export const knownPosts = new Map<number, ForumPost>()
export const imageCache = new Map<string, Promise<string>>()
const researchPageCache = new Map<string, {expires: number; value: Promise<unknown>}>()
let cachedResearchApi: TreeholeResearchAPI | undefined

function cachedResearch<T>(key: string, request: () => Promise<T>) {
    const current = researchPageCache.get(key)
    if (current && current.expires > Date.now()) return current.value as Promise<T>
    const value = request()
    researchPageCache.set(key, {expires: Date.now() + 20_000, value})
    const discard = () => { if (researchPageCache.get(key)?.value === value) researchPageCache.delete(key) }
    void value.then(result => { if (result && typeof result === 'object' && 'ok' in result && !result.ok) discard() }, discard)
    if (researchPageCache.size > 128) researchPageCache.delete(researchPageCache.keys().next().value!)
    return value
}

export function resetFeedCache() {
    for (const key of researchPageCache.keys()) {
        if (!key.startsWith('floors:')) researchPageCache.delete(key)
    }
}

export function startTreeholeSession(research: TreeholeResearchAPI) {
    researchPageCache.clear()
    imageCache.clear()
    knownPosts.clear()
    cachedResearchApi = {
        ...research,
        posts: before => cachedResearch(`posts:${before ?? ''}`, () => research.posts(before)),
        searchCandidates: (query, accurate, offset, endTime) => cachedResearch(
            `search:${JSON.stringify([query, accurate, offset, endTime])}`,
            () => research.searchCandidates(query, accurate, offset, endTime)),
        floors: (id, offset) => cachedResearch(`floors:${id}:${offset}`, () => research.floors(id, offset))
    }
}

export function api(): TreeholeResearchAPI {
    if (!cachedResearchApi) throw new Error('树洞服务未就绪，请重新启动 FduNav。')
    return cachedResearchApi
}
