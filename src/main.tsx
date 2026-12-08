import {startPlugin} from './shared/start'
import {TreeholePage} from './TreeholePage'
import {createTreeholeClient} from './treehole-client'
import {
    relatedTagsLocally,
    scoreCandidatesLocally,
    type TreeholeResearchAPI
} from './treehole-local-score'

void startPlugin((client,username) => {
    const treehole = createTreeholeClient(client)
    const researchApi: TreeholeResearchAPI = {
        scorePosts: async (posts, interests) => ({ok: true, data: scoreCandidatesLocally(posts, interests)}),
        relatedTags: async (tags, interests) => ({ok: true, data: relatedTagsLocally(tags, interests)}),
        posts: treehole.posts,
        searchCandidates: treehole.searchCandidates,
        fillSearchCounts: treehole.fillSearchCounts,
        image: treehole.image,
        floors: treehole.floors,
        get: () => client.call('research.get'),
        save: input => client.call('research.save',input),
        login: input => client.call('research.login',input),
        logout: () => client.call('research.logout')
    }
    window.research = researchApi
    return <TreeholePage username={username} onSettings={()=>void client.navigate('settings.research')}/>
})
