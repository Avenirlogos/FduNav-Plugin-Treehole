import type {PluginClient} from '@host/plugin-sdk'
import type {Result} from '@host/shared/accounts'
import type {ForumFloor, ForumPage, ForumPost} from './shared/treehole'

const forumOrigin = 'https://forum.fduhole.com'
const requestTimeoutMs = 20_000

const isRecord = (value: unknown): value is Record<string, unknown> =>
    !!value && typeof value === 'object' && !Array.isArray(value)

const positiveInteger = (value: unknown): value is number =>
    Number.isSafeInteger(value) && (value as number) > 0

const countOf = (value: unknown): number | null =>
    Number.isSafeInteger(value) && (value as number) >= 0 ? value as number : null

const textOf = (value: unknown, max: number): string | null => {
    if (typeof value !== 'string') return null
    const text = value.trim()
    return text && text.length <= max ? text : null
}

const timeText = (value: unknown): string | null => {
    if (typeof value !== 'string') return null
    const text = value.trim()
    return text && text.length <= 64 && Number.isFinite(Date.parse(text)) ? text : null
}

function forumFloor(raw: unknown, holeId: number): ForumFloor | null {
    if (!isRecord(raw) || raw.hole_id !== holeId || !positiveInteger(raw.id)) return null
    const content = (row: Record<string, unknown>) => {
        if (row.deleted) return '该楼层已删除'
        if (row.fold_v2) return '已折叠：' + row.fold_v2
        return typeof row.content === 'string' ? row.content : ''
    }
    const mentions = Array.isArray(raw.mention) ? raw.mention.filter(isRecord) : []
    const quote = mentions.find(floor => floor.id === raw.reply_to) ?? mentions[0]
    return {
        id: raw.id,
        number: countOf(raw.ranking) ?? 0,
        created: timeText(raw.time_created) ?? '',
        author: textOf(raw.anonyname, 100) ?? '匿名',
        text: content(raw),
        quote: !raw.deleted && !raw.fold_v2 && quote
            ? {author: textOf(quote.anonyname, 100) ?? '匿名', text: content(quote)}
            : null
    }
}

function threadTime(row: unknown): string | null {
    if (!isRecord(row) || !positiveInteger(row.id)) return null
    return timeText(row.time_created)
}

function forumPost(row: unknown): ForumPost | null {
    const created = threadTime(row)
    if (!created || !isRecord(row) || !positiveInteger(row.id)) {
        throw new Error('无法识别树洞帖子。')
    }
    const floors = isRecord(row.floors) ? row.floors : {}
    if (row.deleted === true || row.time_deleted || (isRecord(floors.first_floor) && floors.first_floor.deleted === true)) {
        return null
    }
    const reply = countOf(row.reply) ?? 0
    return {
        id: row.id,
        created,
        views: countOf(row.view) ?? 0,
        replies: reply,
        tags: Array.isArray(row.tags)
            ? row.tags.flatMap(tag => isRecord(tag) && typeof tag.name === 'string' ? [tag.name] : [])
            : [],
        first: forumFloor(floors.first_floor, row.id),
        last: forumFloor(floors.last_floor, row.id)
    }
}

async function fetchForumJson(client: PluginClient, path: string, params?: Record<string, string | number>) {
    const url = new URL(`${forumOrigin}/api${path}`)
    for (const [key, value] of Object.entries(params ?? {})) {
        url.searchParams.set(key, String(value))
    }
    const res = await client.net.fetch({
        url: url.href,
        responseType: 'json',
        auth: 'campus-forum',
        timeoutMs: requestTimeoutMs
    })
    return res
}

function errorResult(error: unknown, fallback: string): Result<never> {
    return {ok: false, error: error instanceof Error ? error.message : fallback}
}

export function createTreeholeClient(client: PluginClient) {
    return {
        async posts(before: string | null): Promise<Result<ForumPage<ForumPost, string>>> {
            try {
                if (before !== null && (typeof before !== 'string' || before.length > 64 || !Number.isFinite(Date.parse(before)))) {
                    throw new Error('帖子分页时间无效。')
                }
                const res = await fetchForumJson(client, '/holes', {
                    order: 'time_created',
                    size: 10,
                    ...(before ? {offset: before} : {})
                })
                if (!res.ok) throw new Error(`树洞加载失败（HTTP ${res.status}）。`)
                if (!Array.isArray(res.body)) throw new Error('无法识别树洞列表。')
                const ordered = res.body
                    .map(row => ({post: forumPost(row), created: threadTime(row)!}))
                    .sort((a, b) => Date.parse(b.created) - Date.parse(a.created) || (b.post?.id ?? 0) - (a.post?.id ?? 0))
                const oldest = ordered.at(-1)?.created
                return {
                    ok: true,
                    data: {
                        items: ordered.flatMap(r => r.post ? [r.post] : []),
                        next: res.body.length === 10 && oldest && oldest !== before ? oldest : null
                    }
                }
            } catch (error) {
                return errorResult(error, '树洞加载失败。')
            }
        },

        async searchCandidates(query: string, accurate: boolean, offset: number, endTime: number | null): Promise<Result<ForumPage<ForumPost, number>>> {
            try {
                if (typeof query !== 'string' || !query.trim() || query.length > 128 || typeof accurate !== 'boolean' ||
                    !Number.isSafeInteger(offset) || offset < 0 || offset > 10000 ||
                    (endTime !== null && (!Number.isSafeInteger(endTime) || endTime <= 0))) {
                    throw new Error('树洞搜索参数无效。')
                }
                const size = 20
                const res = await fetchForumJson(client, '/floors/search', {
                    search: query,
                    accurate: String(accurate),
                    offset,
                    size,
                    ...(endTime === null ? {} : {end_time: endTime})
                })
                if (!res.ok) throw new Error(`树洞搜索失败（HTTP ${res.status}）。`)
                if (!Array.isArray(res.body)) throw new Error('无法识别树洞搜索结果。')
                const openings = new Map<number, number>()
                for (const row of res.body) {
                    if (isRecord(row) && row.ranking === 0 && !row.deleted && !row.fold_v2 &&
                        positiveInteger(row.hole_id) && positiveInteger(row.id)) {
                        openings.set(row.hole_id, row.id)
                    }
                    if (openings.size >= 4) break
                }
                const items: ForumPost[] = []
                const ids = [...openings.keys()]
                for (let i = 0; i < ids.length; i += 2) {
                    const details = await Promise.all(ids.slice(i, i + 2).map(async id => {
                        const detail = await fetchForumJson(client, `/holes/${id}`)
                        if (detail.status === 404) return null
                        if (!detail.ok) throw new Error('树洞搜索结果详情暂不可用。')
                        const post = forumPost(detail.body)
                        return post?.id === id && post.first?.id === openings.get(id) &&
                            !post.first?.text.startsWith('已折叠：') ? post : null
                    }))
                    for (const post of details) if (post) items.push(post)
                }
                return {
                    ok: true,
                    data: {
                        items,
                        next: res.body.length >= size && offset + size <= 10000 ? offset + size : null
                    }
                }
            } catch (error) {
                return errorResult(error, '树洞搜索失败。')
            }
        },

        async floors(id: number, offset: number): Promise<Result<ForumPage<ForumFloor, number>>> {
            try {
                if (!positiveInteger(id)) throw new Error('洞号无效。')
                if (!Number.isSafeInteger(offset) || offset < 0) throw new Error('楼层偏移无效。')
                const limit = 30
                const res = await fetchForumJson(client, `/holes/${id}/floors`, {
                    offset,
                    size: limit,
                    sort: 'asc',
                    order_by: 'id'
                })
                if (!res.ok) throw new Error(`树洞楼层加载失败（HTTP ${res.status}）。`)
                if (!Array.isArray(res.body)) throw new Error('无法识别树洞楼层。')
                const items = res.body
                    .map(row => forumFloor(row, id))
                    .filter((floor): floor is ForumFloor => floor !== null)
                return {
                    ok: true,
                    data: {
                        items,
                        next: res.body.length === limit ? offset + res.body.length : null
                    }
                }
            } catch (error) {
                return errorResult(error, '树洞楼层加载失败。')
            }
        },

        async image(rawUrl: string): Promise<Result<string>> {
            try {
                let url: URL
                try {
                    url = new URL(rawUrl)
                } catch {
                    throw new Error('树洞图片地址无效。')
                }
                if (url.protocol !== 'https:' || !(url.hostname === 'fduhole.com' || url.hostname.endsWith('.fduhole.com')) ||
                    url.username || url.password || url.search.length > 4096) {
                    throw new Error('树洞图片地址无效。')
                }
                const res = await client.net.fetch({
                    url: url.href,
                    responseType: 'dataUrl',
                    auth: 'campus-forum',
                    timeoutMs: requestTimeoutMs
                })
                if (!res.ok || typeof res.body !== 'string') throw new Error('树洞图片加载失败。')
                return {ok: true, data: res.body}
            } catch (error) {
                return errorResult(error, '树洞图片加载失败。')
            }
        }
    }
}
