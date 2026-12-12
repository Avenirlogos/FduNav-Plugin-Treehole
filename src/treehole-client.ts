import type {PluginClient} from '@host/plugin-sdk'
import type {Result} from '@host/shared/accounts'
import type {ForumFloor, ForumPage, ForumPost} from './shared/treehole'
import type {TreeholeResearchAPI} from './treehole-local-score'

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
    return {
        id: row.id,
        created,
        views: countOf(row.view),
        replies: countOf(row.reply),
        tags: Array.isArray(row.tags)
            ? row.tags.flatMap(tag => isRecord(tag) && typeof tag.name === 'string' ? [tag.name] : [])
            : [],
        first: forumFloor(floors.first_floor, row.id),
        last: forumFloor(floors.last_floor, row.id)
    }
}

function postsPage(rows: unknown[], before: string | null): ForumPage<ForumPost, string> {
    // Deleted posts still count toward the server's page size and time cursor.
    const ordered = rows.map(row => ({post: forumPost(row), created: threadTime(row)!}))
        .sort((a, b) => Date.parse(b.created) - Date.parse(a.created) || (b.post?.id ?? 0) - (a.post?.id ?? 0))
    const oldest = ordered.at(-1)?.created
    return {
        items: ordered.flatMap(({post}) => post ? [post] : []),
        next: rows.length === 10 && oldest && oldest !== before ? oldest : null
    }
}

function searchPage(rows: unknown[], offset: number): ForumPage<ForumPost, number> {
    // The forum searches floors. Only visible opening floors represent post candidates.
    const openings = new Map<number, ForumPost>()
    for (const row of rows) {
        if (!isRecord(row) || row.ranking !== 0 || row.deleted || row.fold_v2 || !positiveInteger(row.hole_id)) continue
        if (!positiveInteger(row.id) || !timeText(row.time_created) || openings.has(row.hole_id)) continue
        const hole = isRecord(row.hole) ? row.hole : {}
        const floors = isRecord(hole.floors) ? hole.floors : {}
        const post = forumPost({
            ...hole, id: row.hole_id, time_created: row.time_created,
            floors: {...floors, first_floor: row}
        })
        if (post) openings.set(post.id, post)
    }
    return {items: [...openings.values()], next: rows.length === 20 && offset + 20 <= 10000 ? offset + 20 : null}
}

async function readPage<T, C>(request: Promise<Result<unknown>>, label: string, cursorType: 'string' | 'number',
                               fromRows: (rows: unknown[]) => ForumPage<T, C>,
                               normalizeItem?: (item: T) => T): Promise<Result<ForumPage<T, C>>> {
    const result = await request
    if (!result.ok) return result
    const data = result.data
    if (Array.isArray(data)) return {ok: true, data: fromRows(data)}
    // Hosts that already normalize the forum response also supply their own cursor.
    if (isRecord(data) && Array.isArray(data.items) && (data.next === null || typeof data.next === cursorType)) {
        const page = data as unknown as ForumPage<T, C>
        return {ok: true, data: normalizeItem ? {...page, items: page.items.map(normalizeItem)} : page}
    }
    throw new Error(`无法识别宿主返回的树洞${label}数据。`)
}

type ForumReads = Pick<TreeholeResearchAPI, 'posts' | 'searchCandidates' | 'floors' | 'image'>

function publicRaster(body: unknown, contentType: string): string | null {
    const type = contentType.split(';')[0].trim().toLowerCase()
    if (!['text/plain', 'application/octet-stream'].includes(type) || typeof body !== 'string') return null
    const limit = 8 * 1024 * 1024
    if (!body.length || body.length > 4 * Math.ceil(limit / 3) || body.length % 4 !== 0 ||
        body.length / 4 * 3 - (body.endsWith('==') ? 2 : body.endsWith('=') ? 1 : 0) > limit) return null
    let head: string
    try { head = atob(body.slice(0, 32)) } catch { return null }
    const mime = head.startsWith('\x89PNG\r\n\x1a\n') ? 'png'
        : head.startsWith('\xff\xd8\xff') ? 'jpeg'
        : /^GIF8[79]a/.test(head) ? 'gif'
        : head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP' ? 'webp'
        : head.slice(4, 8) === 'ftyp' && /^(avif|avis)$/.test(head.slice(8, 12)) ? 'avif' : null
    return mime ? 'data:image/' + mime + ';base64,' + body : null
}

export function createTreeholeClient(client: PluginClient, decode?: (data: string) => Promise<void>): ForumReads & Pick<TreeholeResearchAPI, 'fillSearchCounts'> {
    // Some SDK versions omit these operations from their TypeScript declarations.
    const call = client.call.bind(client) as unknown as <K extends keyof ForumReads>(
        operation: `research.${K}`, ...args: Parameters<ForumReads[K]>
    ) => K extends 'image' ? Promise<Result<string>> : Promise<Result<unknown>>

    async function readImage(url: string): Promise<Result<string>> {
        const asset = new URL(url)
        if (asset.protocol !== 'https:' || asset.username || asset.password || asset.port ||
            !(asset.hostname === 'fduhole.com' || asset.hostname.endsWith('.fduhole.com'))) {
            return {ok: false, error: '树洞图片地址无效。'}
        }
        const viaNet = async (authenticated: boolean): Promise<Result<string>> => {
            const response = await client.net.fetch({url, responseType: 'dataUrl', ...(authenticated ? {auth: 'campus-forum' as const} : {})})
            return response.ok && typeof response.body === 'string' && response.body.startsWith('data:image/')
                ? {ok: true, data: response.body}
                : {ok: false, error: `树洞图片读取失败（HTTP ${response.status}）。`}
        }
        // DanXi reads display images from these two hosts without a forum token.
        let publicNetworkDenied = false
        if (client.net && (asset.hostname === 'image.fduhole.com' || asset.hostname === 'static.fduhole.com')) {
            try {
                const result = await viaNet(false)
                if (result.ok) {
                    await decode?.(result.data)
                    return result
                }
            } catch (e) { publicNetworkDenied = e instanceof Error && e.message.includes('目标网络未获准') }
            if (!publicNetworkDenied && asset.hostname === 'image.fduhole.com') {
                try {
                    const res = await client.net.fetch({url, responseType: 'base64'})
                    const data = res.ok && publicRaster(res.body, res.headers['content-type'] ?? '')
                    if (data) {
                        await decode?.(data)
                        return {ok: true, data}
                    }
                } catch { /* Continue with the host image reader. */ }
            }
        }
        const unavailable = '插件缺少对应服务权限。'
        try {
            const result = await call('research.image', url)
            if (!result.ok && publicNetworkDenied && result.error.includes('图片类型无法识别')) {
                return {ok: false, error: '公开图床请求未获准；宿主图片接口返回：' + result.error}
            }
            if (result.ok) {
                await decode?.(result.data)
                return result
            }
            if (!client.net || result.error !== unavailable) return result
        } catch (error) {
            if (!client.net || !(error instanceof Error) || error.message !== unavailable) throw error
        }
        const result = await viaNet(true)
        if (result.ok) await decode?.(result.data)
        return result
    }

    // The host allows eight outstanding resource requests per plugin. Leave slots for feed reads.
    let activeImages = 0
    const waitingImages: Array<() => void> = []
    const posts: ForumReads['posts'] = before => readPage(call('research.posts', before), '列表', 'string', rows => postsPage(rows, before))

    async function withCounts(post: ForumPost): Promise<ForumPost> {
        if (!positiveInteger(post.id) || (post.views != null && post.replies != null)) return post
        let counts: Pick<ForumPost, 'views' | 'replies'> | undefined
        if (client.net) {
            try {
                const res = await client.net.fetch({url: 'https://forum.fduhole.com/api/holes/' + post.id,
                    auth: 'campus-forum', responseType: 'json'})
                if (!res.ok) return post
                if (isRecord(res.body) && res.body.id === post.id && !res.body.deleted && !res.body.time_deleted) {
                    counts = {views: countOf(res.body.view), replies: countOf(res.body.reply)}
                }
            } catch { /* Older hosts provide only the dated research feed. */ }
        }
        if (!counts && Number.isFinite(Date.parse(post.created))) {
            const page = await posts(new Date(Date.parse(post.created) + 1000).toISOString())
            if (page.ok) counts = page.data.items.find(item => item.id === post.id)
        }
        return counts ? {...post, views: counts.views ?? post.views, replies: counts.replies ?? post.replies} : post
    }
    return {
        posts,
        async fillSearchCounts(items, signal) {
            const filled: ForumPost[] = []
            for (let i = 0; i < items.length; i += 2) {
                signal.throwIfAborted()
                filled.push(...await Promise.all(items.slice(i, i + 2).map(post => withCounts(post).catch(() => post))))
            }
            signal.throwIfAborted()
            return filled
        },
        searchCandidates: (query, accurate, offset, endTime) => readPage(
            call('research.searchCandidates', query, accurate, offset, endTime), '搜索', 'number', rows => searchPage(rows, offset),
            // Older hosts fill missing counters on a bare search hit with a pair of zeroes.
            post => post.views === 0 && post.replies === 0 && !post.last ? {...post, views: null, replies: null} : post),
        floors: (id, offset) => readPage(call('research.floors', id, offset), '楼层', 'number', rows => ({
            items: rows.map(row => forumFloor(row, id)).filter((floor): floor is ForumFloor => floor !== null),
            next: rows.length === 30 ? offset + rows.length : null
        })),
        async image(url) {
            if (activeImages >= 4) await new Promise<void>(resolve => waitingImages.push(resolve))
            else activeImages++
            try {
                return await readImage(url)
            } finally {
                const next = waitingImages.shift()
                if (next) next()
                else activeImages--
            }
        }
    }
}
