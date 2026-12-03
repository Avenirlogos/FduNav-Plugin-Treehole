import type {Result} from '@host/shared/accounts'
import {startPlugin} from './shared/start'
import {TreeholePage} from './TreeholePage'
import {
    relatedTagsLocally,
    scoreCandidatesLocally,
    type ForumSemanticResult,
    type TreeholeResearchAPI
} from './treehole-local-score'

let hostScoringAvailable = true

void startPlugin((client,username) => {
    const dynamicCall = client.call as unknown as <T>(operation: string, ...args: unknown[]) => Promise<Result<T>>
    const researchApi: TreeholeResearchAPI = {
        scorePosts: async (posts, interests) => {
            if (hostScoringAvailable) {
                try {
                    return await dynamicCall<ForumSemanticResult>('research.scorePosts', posts, interests)
                } catch {
                    hostScoringAvailable = false
                }
            }
            return {ok: true, data: scoreCandidatesLocally(posts, interests)}
        },
        relatedTags: async (tags, interests) => {
            if (hostScoringAvailable) {
                try {
                    return await dynamicCall<[string, number][]>('research.relatedTags', tags, interests)
                } catch {
                    hostScoringAvailable = false
                }
            }
            return {ok: true, data: relatedTagsLocally(tags, interests)}
        },
        posts: before => client.call('research.posts',before),
        searchCandidates: (query,accurate,offset,endTime) => client.call('research.searchCandidates',query,accurate,offset,endTime),
        image: url => client.call('research.image',url),
        floors: (id,offset) => client.call('research.floors',id,offset),
        get: () => client.call('research.get'),
        save: input => client.call('research.save',input),
        login: input => client.call('research.login',input),
        logout: () => client.call('research.logout')
    }
    window.research = researchApi
    return <TreeholePage username={username} onSettings={()=>void client.navigate('settings.research')}/>
})
