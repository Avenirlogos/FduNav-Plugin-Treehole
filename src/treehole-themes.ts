import {createContext, createElement, useContext} from 'react'
import type {ReactNode} from 'react'

export type TreeholeThemeId = 'default' | 'guji' | 'broadsheet' | 'terminal'
export type BroadsheetTier = 'lead' | 'feature' | 'standard' | 'brief'
export type GujiPaperId = 'xuan' | 'candle' | 'qing'

export const gujiPapers: ReadonlyArray<{id: GujiPaperId; label: string}> = [
    {id: 'xuan', label: '竹宣'},
    {id: 'candle', label: '燭影'},
    {id: 'qing', label: '竹箋'},
]

const gujiPaperIds = new Set<GujiPaperId>(gujiPapers.map(paper => paper.id))

export function readGujiPaper(raw: string | null): GujiPaperId {
    return raw && gujiPaperIds.has(raw as GujiPaperId) ? raw as GujiPaperId : 'xuan'
}

export const gujiPaperStorageKey = (username: string) => 'fdunav:treehole:guji-paper:v1:' + username

export interface TreeholeThemeMeta {
    id: TreeholeThemeId
    name: string
    swatches: [string, string, string, string]
}

export const treeholeThemes: readonly TreeholeThemeMeta[] = [
    {id: 'default', name: '默认素净', swatches: ['#f8fafc', '#e8edf2', '#4b5563', '#2563eb']},
    {id: 'guji', name: '线装古籍', swatches: ['#efe2c4', '#d9c9a6', '#261b12', '#9b2c25']},
    {id: 'broadsheet', name: '旦园晨报', swatches: ['#f4efe4', '#faf6ec', '#161614', '#b3261e']},
    {id: 'terminal', name: '日月光华', swatches: ['#080c0f', '#0d1419', '#6ee7a4', '#f4be5e']},
]

export const defaultTheme: TreeholeThemeId = 'default'
export function broadsheetFontSize(post: {views: number | null; replies: number | null}): number {
    const heat = Math.max(0, post.views ?? 0) + 8 * Math.max(0, post.replies ?? 0)
    return Math.min(24, 14 + 1.05 * Math.log2(1 + heat / 8))
}
const themeIds = new Set<TreeholeThemeId>(treeholeThemes.map(theme => theme.id))

export function readTheme(raw: string | null): TreeholeThemeId {
    return raw && themeIds.has(raw as TreeholeThemeId) ? raw as TreeholeThemeId : defaultTheme
}

export function assignBroadsheetTiers<T extends {id: number; views: number | null}>(posts: readonly T[]): Map<number, BroadsheetTier> {
    const tiers = new Map<number, BroadsheetTier>()
    if (!posts.length) return tiers
    if (posts.length === 1) {
        tiers.set(posts[0].id, 'lead')
        return tiers
    }
    const maxViews = Math.max(...posts.map(post => post.views ?? 0))
    const minViews = Math.min(...posts.map(post => post.views ?? 0))
    if (maxViews === minViews) {
        posts.forEach((post, index) => tiers.set(post.id, index === 0 ? 'lead' : index % 3 === 1 ? 'feature' : 'standard'))
        return tiers
    }
    const denom = Math.max(1, posts.length - 1)
    let hasLead = false
    for (const post of posts) {
        const higher = posts.reduce((count, candidate) => (candidate.views ?? 0) > (post.views ?? 0) ? count + 1 : count, 0)
        const rank = higher / denom
        if (higher === 0 && !hasLead) {
            tiers.set(post.id, 'lead')
            hasLead = true
        } else if (higher === 0 || rank <= 0.3) {
            tiers.set(post.id, 'feature')
        } else if (rank <= 0.65) {
            tiers.set(post.id, 'standard')
        } else {
            tiers.set(post.id, 'brief')
        }
    }
    return tiers
}

export interface TreeholeThemeContextValue {
    theme: TreeholeThemeId
    formatText: (text: string) => string
}

export const TreeholeThemeContext = createContext<TreeholeThemeContextValue>({theme: defaultTheme, formatText: text => text})

export function useTreeholeTheme() {
    return useContext(TreeholeThemeContext)
}

export function TreeholeThemeProvider({theme, formatText, children}: TreeholeThemeContextValue & {children: ReactNode}) {
    return createElement(TreeholeThemeContext.Provider, {value: {theme, formatText}}, children)
}

export const themeStorageKey = (username: string) => 'fdunav:treehole:theme:v1:' + username
