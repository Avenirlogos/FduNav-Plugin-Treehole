import type {ForumPost} from './shared/treehole'
import {inTreeholeSection, type SectionChoice, type TreeholeSection, treeholeSections} from './shared/treehole-sections'

export interface TreeholeFilters {
    hideStarTags: boolean
    garyArmy: boolean
    blockedTags: string[]
    blockedPosts: number[]
    blockedSections: TreeholeSection[]
}

export const emptyFilters = (): TreeholeFilters => ({
    hideStarTags: false,
    garyArmy: false,
    blockedTags: [],
    blockedPosts: [],
    blockedSections: []
})

function strings(value: unknown) {
    return Array.isArray(value)
        ? [...new Set(value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).map(item => item.trim()))]
        : []
}

export function readFilters(json: string | null): TreeholeFilters {
    if (!json) return emptyFilters()
    try {
        const value = JSON.parse(json) as Record<string, unknown>
        const blockedSections = strings(value.blockedSections)
            .filter((item): item is TreeholeSection => Object.hasOwn(treeholeSections, item))
        const blockedPosts = strings(value.blockedPosts)
            .flatMap(item => /^\d+$/.test(item) ? [Number(item)] : [])
            .filter(Number.isSafeInteger)
        return {
            hideStarTags: value.hideStarTags === true,
            garyArmy: value.garyArmy === true,
            blockedTags: strings(value.blockedTags).slice(0, 100),
            blockedPosts: [...new Set(blockedPosts)].slice(0, 200),
            blockedSections
        }
    } catch {
        return emptyFilters()
    }
}

export function splitFilterInput(value: string) {
    return [...new Set(value.split(/[\n,，;；]+/).map(item => item.trim()).filter(Boolean))]
}

const normalize = (value: string) => value.trim().toLocaleLowerCase()

export function postMatchesFilters(post: ForumPost, filters: TreeholeFilters, section?: SectionChoice) {
    if (filters.blockedPosts.includes(post.id)) return true
    if (filters.hideStarTags && post.tags.some(tag => tag.includes('*'))) return true
    const blockedTags = filters.blockedTags.map(normalize)
    if (blockedTags.some(tag => post.tags.some(value => normalize(value) === tag))) return true
    if (!section && filters.blockedSections.some(value => inTreeholeSection(post, value))) return true
    return false
}
