import type {Result} from '@host/shared/accounts'
import type {ResearchAPI} from '@host/shared/research'
import type {ForumFloor, ForumPage, ForumPost} from './shared/treehole'

export interface ForumCandidate {
    id: number
    body: string
    tags: string[]
}

export interface ForumSemanticResult {
    scores: [number, number][]
    bodyRuns: number
    cachedBodies: number
    uniqueBodies: number
}

export interface TreeholeResearchAPI extends ResearchAPI {
    posts(before: string | null): Promise<Result<ForumPage<ForumPost, string>>>
    searchCandidates(query: string, accurate: boolean, offset: number, endTime: number | null): Promise<Result<ForumPage<ForumPost, number>>>
    fillSearchCounts(posts: ForumPost[], signal: AbortSignal): Promise<ForumPost[]>
    image(url: string): Promise<Result<string>>
    floors(id: number, offset: number): Promise<Result<ForumPage<ForumFloor, number>>>
    scorePosts?(posts: ForumCandidate[], interests: string[]): Promise<Result<ForumSemanticResult>>
    relatedTags?(tags: string[], interests: string[]): Promise<Result<[string, number][]>>
}

const topicKeywords: Record<string, RegExp> = {
    求助: /求助|求问|请教|怎么办|请问/,
    学业: /学业|考试|绩点|选课|作业|课程|复习/,
    美食: /美食|食堂|好吃|餐厅|外卖/,
    生活: /生活|宿舍|寝室|快递|洗衣/,
    运动: /运动|跑步|篮球|足球|羽毛球|健身/,
    实习: /实习|面试|求职|招聘|秋招/,
    交易: /交易|二手|转卖|闲置|转让/,
}

const normalize = (value: string) => value.normalize('NFKC').trim().toLowerCase()

export function scoreCandidatesLocally(posts: ForumCandidate[], interests: string[]): ForumSemanticResult {
    const terms = [...new Set(interests.map(normalize).filter(Boolean))]
    const scores: [number, number][] = []
    if (terms.length) {
        for (const post of posts) {
            const tags = post.tags.map(normalize).filter(Boolean)
            const body = normalize(post.body)
            let best = 0
            for (const term of terms) {
                if (tags.some(tag => tag === term)) {
                    best = Math.max(best, 0.55)
                } else if (tags.some(tag => tag.includes(term) || term.includes(tag))) {
                    best = Math.max(best, 0.40)
                } else if (body.includes(term) || topicKeywords[term]?.test(body)) {
                    best = Math.max(best, 0.30)
                }
            }
            if (best > 0) scores.push([post.id, best])
        }
    }
    return {
        scores,
        bodyRuns: 0,
        cachedBodies: posts.length,
        uniqueBodies: posts.length
    }
}

export function relatedTagsLocally(tags: string[], interests: string[]): [string, number][] {
    const terms = [...new Set(interests.map(normalize).filter(Boolean))]
    if (!terms.length) return []
    const hits: [string, number][] = []
    for (const raw of tags) {
        const tag = normalize(raw)
        if (!tag) continue
        let score = 0
        for (const term of terms) {
            if (tag === term) score = Math.max(score, 1)
            else if (tag.includes(term) || term.includes(tag)) score = Math.max(score, 0.75)
        }
        if (score > 0) hits.push([raw, score])
    }
    return hits.sort((a, b) => b[1] - a[1])
}
