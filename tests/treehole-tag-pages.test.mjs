import test from 'node:test'
import assert from 'node:assert/strict'
import {readTagPage} from '../src/treehole-tag-pages.ts'

const date = i => new Date(Date.UTC(2026, 11, 20-i)).toISOString()
const post = (id, tag) => ({id, tags:[tag], first:{text:'正文不含标签名'}})
const ok = (items, next) => ({ok:true, data:{items,next}})
const signal = new AbortController().signal

test('an exhausted text search does not truncate older tag-only hits after sparse feed pages', async () => {
    const before = [], offsets = []
    const api = {
        searchCandidates: async (_, __, offset) => { offsets.push(offset); return ok([post(1,'生活')], null) },
        posts: async cursor => {
            before.push(cursor)
            const n = before.length
            assert.equal(cursor, n === 1 ? null : date(n-1))
            return n === 6 ? ok([post(8,'生活'),post(9,'生活'),post(10,'生活区')],null)
                : ok([post(n, n === 1 ? '生活' : '其他')],date(n))
        }
    }
    const read = c => readTagPage(api,'生活',c,[post(1,'生活')],p=>p.id!==9,signal)
    const first = await read(null)
    assert.deepEqual(first.data.items.map(p=>p.id),[1])
    const sparse = await read(first.data.next)
    assert.deepEqual(sparse.data.items,[])
    assert.equal(sparse.data.next.manual,true)
    const last = await read(sparse.data.next)
    assert.deepEqual(last,ok([post(8,'生活')],null))
    assert.deepEqual(offsets,[0])
})

test('search pagination can outlive the feed, and cancelled navigation stops further requests', async () => {
    const api = {posts: async () => ok([],null), searchCandidates: async (_,__,offset) =>
        offset === 0 ? ok([],20) : ok([post(7,'标签')],null)}
    const read = (c,s=signal) => readTagPage(api,'标签',c,[],()=>true,s)
    const first = await read(null)
    assert.equal(first.data.next.before,null)
    assert.deepEqual(await read(first.data.next),ok([post(7,'标签')],null))
    await assert.rejects(read(null,AbortSignal.abort()),{name:'AbortError'})
})
