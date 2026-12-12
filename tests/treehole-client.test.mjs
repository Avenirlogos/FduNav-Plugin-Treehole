import assert from 'node:assert/strict'
import test from 'node:test'
import {createTreeholeClient} from '../src/treehole-client.ts'
import {emptyPreferences, loadFeedBatch} from '../src/treehole-recommendations.ts'

const ok = data => ({ok: true, data})
test('an undecodable public data URL still falls back to the host for the same URL', async () => {
    const url = 'https://image.fduhole.com/photo.jpg'
    const fallback = 'data:image/jpeg;base64,fixture'
    const calls = []
    const api = createTreeholeClient({
        net: {fetch: async ({responseType}) => responseType === 'dataUrl'
            ? {ok:true, body:'data:image/png;base64,AAAA'} : {ok:false}},
        call: async (name, src) => { calls.push([name, src]); return ok(fallback) }
    }, async data => { if (data !== fallback) throw Error('decode failed') })
    assert.deepEqual(await api.image(url), ok(fallback))
    assert.deepEqual(calls, [['research.image', url]])
})
test('a private-network denial is not retried as a public byte request, and both failures are reported', async () => {
    const types = []
    const api = createTreeholeClient({net:{fetch:async req => {
        types.push(req.responseType); throw new Error('目标网络未获准')
    }}, call:async () => ({ok:false, error:'树洞图片类型无法识别。'})})
    const result = await api.image('https://image.fduhole.com/images/post.jpg')
    assert.equal(result.ok,false)
    assert.match(result.error,/公开图床请求未获准.*图片类型无法识别/)
    assert.deepEqual(types,['dataUrl'])
})
test('only recognised bounded raster bytes on the public image host can repair a wrong MIME', async () => {
    const url = 'https://image.fduhole.com/demo.png'
    const denied = {ok: false, error: '树洞图片类型无法识别。'}
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex').toString('base64')
    let type = ' TEXT/PLAIN; charset=utf-8', body = png, status = 200
    const reads = []
    const api = createTreeholeClient({call: async () => denied, net: {fetch: async req => {
        reads.push(req)
        if (req.responseType === 'dataUrl') throw Error('仅支持静态图片类型')
        return {ok: status === 200, status, headers: {'content-type': type}, body}
    }}})
    assert.deepEqual(await api.image(url), ok('data:image/png;base64,' + png))
    type = 'application/octet-stream'
    body = Buffer.from('GIF89a123456789', 'ascii').toString('base64')
    assert.deepEqual(await api.image(url), ok('data:image/gif;base64,' + body))
    for (const bytes of ['<html>not an image</html>', 'plain text', 'GIF8']) {
        body = Buffer.from(bytes).toString('base64')
        assert.deepEqual(await api.image(url), denied)
    }
    body = png + 'A'.repeat(4 * Math.ceil(8 * 1024 * 1024 / 3))
    assert.deepEqual(await api.image(url), denied)
    body = png; status = 404
    assert.deepEqual(await api.image(url), denied)
    type = 'text/html'; status = 200
    assert.deepEqual(await api.image(url), denied)
    assert.ok(reads.every(r => !r.auth))
})
test('forum images use the available host reader and preserve service failures', async () => {
    const url = 'https://forum.fduhole.com/uploads/test.webp'
    const data = 'data:image/webp;base64,AAAA'
    const client = {call: async () => { throw Error('插件缺少对应服务权限。') }, net: {
        fetch: async request => {
            assert.deepEqual(request, {url, auth: 'campus-forum', responseType: 'dataUrl'})
            return {ok: true, status: 200, body: data}
        }
    }}
    assert.deepEqual(await createTreeholeClient(client).image(url), ok(data))
    client.net.fetch = () => assert.fail('should not retry a login error or a successful read')
    for (const result of [ok(data), {ok: false, error: '请重新登录。'}]) {
        client.call = async () => result
        assert.deepEqual(await createTreeholeClient(client).image(url), result)
    }
})
test('public image hosts can load without a forum token; private images still use research', async () => {
    const data = 'data:image/webp;base64,AAAA'
    const signed = []
    const publicReads = []
    const denied = {ok: false, error: '请重新登录。'}
    const api = createTreeholeClient({
        call: async (name, url) => { assert.equal(name, 'research.image'); signed.push(url); return denied },
        net: {fetch: async request => { publicReads.push(request); return {ok: true, body: data} }}
    })
    for (const host of ['image', 'static']) {
        const url = 'https://' + host + '.fduhole.com/images/test.jpg'
        assert.deepEqual(await api.image(url), ok(data))
        assert.deepEqual(publicReads.at(-1), {url, responseType: 'dataUrl'})
    }
    const privateUrl = 'https://forum.fduhole.com/images/test.jpg'
    assert.deepEqual(await api.image(privateUrl), denied)
    assert.deepEqual(signed, [privateUrl])
    assert.equal(publicReads.length, 2)
})
test('a gallery queues reads below the eight-request host limit', async () => {
    let active = 0, peak = 0
    const data = 'data:image/png;base64,AAAA'
    const api = createTreeholeClient({call: async () => {
        active++; peak = Math.max(peak, active)
        await new Promise(resolve => setTimeout(resolve, 5))
        active--
        return ok(data)
    }})
    const reads = Array.from({length: 16}, (_, n) => api.image('https://forum.fduhole.com/' + n + '.png'))
    assert.ok((await Promise.all(reads)).every(r => r.ok))
    assert.ok(peak > 1 && peak < 8, 'peak parallel image requests: ' + peak)
})
const clientFor = (operation, handler) => createTreeholeClient({
    call(name, ...args) {
        assert.equal(name, 'research.' + operation)
        return Promise.resolve(handler(...args))
    }
})

function floor(id, ranking = 0) {
    return {id: 100 * id + ranking, hole_id: id, ranking, content: '正文', anonyname: '洞主',
        time_created: new Date(Date.UTC(2026, 10, id)).toISOString()}
}
function hole(id) {
    return {id, time_created: floor(id).time_created, tags: [{name: '生活'}], view: 12, reply: 1,
        floors: {first_floor: floor(id), last_floor: floor(id, 1)}}
}

test('recommendations consume raw pages, retaining the cursor of a deleted final row', async () => {
    const oldest = hole(1).time_created
    const rows = Array.from({length: 10}, (_, i) => hole(i + 1))
    rows[0].deleted = true
    const calls = []
    const api = clientFor('posts', before => {
        calls.push(before)
        if (before === null) return ok(rows)
        assert.equal(before, oldest)
        return ok([])
    })
    const readBatch = cursor => loadFeedBatch(cursor, 'recommended', emptyPreferences,
        api.posts, new AbortController().signal, new Set(), {bonuses: new Map(), ready: () => false})
    const first = await readBatch(null)
    assert.deepEqual(first.data.items.map(p => p.id).sort((a, b) => a - b), [2,3,4,5,6,7,8,9,10])
    assert.deepEqual(first.data.items[0].tags, ['生活'])
    assert.equal(first.data.items[0].first.text, '正文')
    assert.equal(first.data.next.before, oldest)
    assert.deepEqual(await readBatch(first.data.next), ok({items: [], next: null}))
    assert.deepEqual(calls, [null, oldest])
})

test('raw search pages use the post id and advance by raw hits including filtered replies', async () => {
    const rows = Array.from({length: 20}, () => floor(7, 2))
    rows[0] = {...floor(3), hole: hole(3)}
    rows[1] = floor(3)
    rows[2] = {...floor(4), deleted: true}
    rows[3] = {...floor(5), fold_v2: '折叠'}
    const api = clientFor('searchCandidates', (query, accurate, offset, endTime) => {
        assert.deepEqual([query, accurate, endTime], ['生活', true, null])
        return ok(offset === 0 ? rows : [floor(6)])
    })
    const first = await api.searchCandidates('生活', true, 0, null)
    assert.deepEqual(first.data.items.map(p => p.id), [3])
    assert.equal(first.data.items[0].first.id, 300)
    assert.deepEqual(first.data.items[0].tags, ['生活'])
    assert.equal(first.data.next, 20)
    const last = await api.searchCandidates('生活', true, first.data.next, null)
    assert.equal(last.data.items[0].id, 6)
    assert.equal(last.data.next, null)
})

test('search counts are joined by hole ID, distinguishing unavailable from actual zero', async () => {
    const requests = []
    const api = createTreeholeClient({
        call: async () => ok([floor(2), floor(3), floor(4), {...floor(5), hole: {...hole(5), view: 0, reply: 0}}]),
        net: {fetch: async req => {
            const id = Number(req.url.split('/').at(-1))
            assert.equal(req.auth, 'campus-forum')
            assert.equal(req.responseType, 'json')
            requests.push(id)
            if (id === 3) return {ok: false, status: 404}
            return {ok: true, body: {id, view: id === 4 ? 0 : 472, reply: id === 4 ? 0 : 13}}
        }}
    })
    const hits = (await api.searchCandidates('正文', false, 0, null)).data.items
    assert.deepEqual(hits.map(p=>p.views), [null,null,null,0])
    const full = await api.fillSearchCounts(hits, new AbortController().signal)
    assert.deepEqual(full.map(p=>[p.views,p.replies]), [[472,13],[null,null],[0,0],[0,0]])
    assert.deepEqual(requests, [2,3,4])
})

test('an older host can recover counters from the dated feed but never from a neighbouring post', async () => {
    const api = createTreeholeClient({call: async (op, cursor) => {
        if (op === 'research.searchCandidates') return ok([floor(6),floor(7)])
        assert.equal(op, 'research.posts')
        assert.ok([6,7].some(id => Date.parse(cursor) === Date.parse(floor(id).time_created) + 1000))
        return ok([hole(6)])
    }})
    const hits = (await api.searchCandidates('正文', false, 0, null)).data.items
    const full = await api.fillSearchCounts(hits, new AbortController().signal)
    assert.deepEqual(full.map(p=>[p.views,p.replies]), [[12,1],[null,null]])
})

test('raw floor pages preserve replies, quoted text, and offsets', async () => {
    const rows = Array.from({length: 30}, (_, i) => floor(7, i))
    rows[1] = {...rows[1], mention: [rows[0]], reply_to: rows[0].id}
    const api = clientFor('floors', (id, offset) => {
        assert.equal(id, 7)
        return ok(offset === 0 ? rows : [])
    })
    const first = await api.floors(7, 0)
    assert.equal(first.data.next, 30)
    assert.equal(first.data.items[1].number, 1)
    assert.deepEqual(first.data.items[1].quote, {author: '洞主', text: '正文'})
    assert.deepEqual(await api.floors(7, first.data.next), ok({items: [], next: null}))
})

test('host-normalized pages, service errors, and malformed responses stay distinct', async () => {
    const cases = [['posts', [null], '2026-11-01'], ['searchCandidates', ['词', false, 0, null], 20], ['floors', [1, 0], 30]]
    for (const [operation, args, cursor] of cases) {
        const page = {items: [], next: cursor}
        const error = {ok: false, error: '旦挞认证已失效，请重新登录。'}
        const responses = [ok(page), error, ok({items: {}, next: null})]
        const api = clientFor(operation, () => responses.shift())
        assert.deepEqual(await api[operation](...args), ok(page))
        assert.equal(await api[operation](...args), error)
        await assert.rejects(api[operation](...args), /无法识别宿主返回的树洞/)
    }
})
