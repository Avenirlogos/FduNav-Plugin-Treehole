import type {ForumPage, ForumPost} from './shared/treehole'
import type {TreeholeResearchAPI} from './treehole-local-score'
import type {Result} from '@host/shared/accounts'

export type TagCursor = {before: string | null; offset: number | null; manual: boolean}
export async function readTagPage(api: Pick<TreeholeResearchAPI, 'posts' | 'searchCandidates'>,
    tag: string, cursor: TagCursor | null, seed: Iterable<ForumPost>, allows: (post: ForumPost) => boolean,
    signal: AbortSignal): Promise<Result<ForumPage<ForumPost, TagCursor>>> {
    signal.throwIfAborted()
    const matches = new Map<number, ForumPost>()
    const key = tag.trim().toLowerCase()
    const collect = (rows: Iterable<ForumPost>) => {
        for (const post of rows) if (post.tags.some(t => t.trim().toLowerCase() === key) && allows(post)) matches.set(post.id, post)
    }
    if (!cursor) collect(seed)
    let before = cursor?.before ?? null
    let offset = cursor ? cursor.offset : 0
    if (offset !== null) {
        const search = await api.searchCandidates(tag, true, offset, null).catch(() => null)
        signal.throwIfAborted()
        if (search?.ok) collect(search.data.items)
        offset = search?.ok && search.data.next !== null && search.data.next > offset ? search.data.next : null
    }
    // A keyword search is not a tag index. Keep walking the dated feed even after search ends.
    if (!cursor || before !== null) for (let i = 0; i < 4; i++) {
        signal.throwIfAborted()
        const page = await api.posts(before)
        signal.throwIfAborted()
        if (!page.ok) return page
        collect(page.data.items)
        const next = page.data.next
        before = next && (!before || Date.parse(next) < Date.parse(before)) ? next : null
        if (!before || matches.size) break
    }
    return {ok: true, data: {items: [...matches.values()], next: before !== null || offset !== null
        ? {before, offset, manual: matches.size === 0} : null}}
}
