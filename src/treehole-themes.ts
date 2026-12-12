import {createContext, createElement, useContext} from 'react'
import type {ReactNode} from 'react'

export type TreeholeThemeId = 'default' | 'guji' | 'broadsheet' | 'terminal'
export type BroadsheetTier = 'lead' | 'feature' | 'standard' | 'brief'

export interface TreeholeThemeMeta {
    id: TreeholeThemeId
    name: string
    swatches: [string, string, string, string]
}

export const treeholeThemes: readonly TreeholeThemeMeta[] = [
    {id: 'default', name: '默认', swatches: ['#f8fafc', '#e8edf2', '#4b5563', '#2563eb']},
    {id: 'guji', name: '古籍', swatches: ['#e6d3aa', '#2d1e17', '#24170f', '#9f221a']},
    {id: 'broadsheet', name: '日报', swatches: ['#faf9f5', '#625f58', '#23221f', '#a62c22']},
    {id: 'terminal', name: '终端', swatches: ['#0c1010', '#69e3a5', '#74cbe8', '#f4c57a']},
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
    const counts = new Map<number, number>()
    for (const post of posts) {
        const views = post.views ?? 0
        counts.set(views, (counts.get(views) ?? 0) + 1)
    }
    const higherCount = new Map<number, number>()
    let preceding = 0
    for (const views of [...counts.keys()].sort((a, b) => b - a)) {
        higherCount.set(views, preceding)
        preceding += counts.get(views)!
    }
    const denom = Math.max(1, posts.length - 1)
    let hasLead = false
    for (const post of posts) {
        const higher = higherCount.get(post.views ?? 0)!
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
