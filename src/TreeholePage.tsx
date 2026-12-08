import {storage as localStorage} from './shared/storage'
import {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState} from 'react'
import type {Result} from '@host/shared/accounts'
import type {ForumFloor, ForumPage, ForumPost} from './shared/treehole'
import type {SectionChoice} from './shared/treehole-sections'
import {TreeholeSections} from './TreeholeSections'
import {Icon} from '@host/renderer/src/Icon'
import {TreeholeBuffer} from './treehole-buffer'
import {TreeholeMonitor} from './TreeholeMonitor'
import {emptyHistory, readHistory} from './treehole-topics'
import {emptyPreferences, loadFeedBatch, readPreferences,
    type FeedCursor, type FeedMode, type ForumPreferences} from './treehole-recommendations'
import {localEmojiFromImage, splitLocalEmojis} from './treehole-emojis'
import {localStickerFromImage, splitLocalStickers} from './treehole-stickers'
import type {TreeholeResearchAPI} from './treehole-local-score'
import {emptyFilters, postMatchesFilters, readFilters, type TreeholeFilters} from './treehole-filters'
import {TreeholeThemeContext, assignBroadsheetTiers, broadsheetFontSize, gujiPaperStorageKey, gujiPapers, readGujiPaper, treeholeThemes, readTheme, themeStorageKey, type BroadsheetTier, type GujiPaperId, type TreeholeThemeId, useTreeholeTheme} from './treehole-themes'
import {gujiFloorLabel, toGujiText} from './treehole-s2t'
import {gujiTime} from './treehole-time'
import {gujiFace, GujiProse, GujiSeal} from './GujiPrint'
import {NewsFold} from './NewsFold'
import {readTagPage, type TagCursor} from './treehole-tag-pages'
import {treeholeSections, type TreeholeSection} from './shared/treehole-sections'
import './styles/treehole.css'
function usePages<T extends {id: number}, C>(initial: C, fetchPage: (cursor: C, signal: AbortSignal) => Promise<Result<ForumPage<T, C>>>) {
    const [items, setItems] = useState<T[]>([])
    const [next, setNext] = useState<C | null>(null)
    const [busy, setBusy] = useState(true)
    const [error, setError] = useState('')
    const generation = useRef(0)
    const active = useRef<AbortController | null>(null)
    const failed = useRef({cursor: initial, append: false})
    const load = useCallback(async (cursor: C, append: boolean) => {
        if (append && active.current && !active.current.signal.aborted) return
        const request = ++generation.current
        active.current?.abort()
        const controller = new AbortController()
        active.current = controller
        setBusy(true)
        setError('')
        try {
            const result = await fetchPage(cursor, controller.signal)
            if (request !== generation.current) return
            if (!result.ok) throw new Error(result.error)
            if (itemsHavePostShape(result.data.items)) rememberPosts(result.data.items)
            setItems(previous => {
                if (!append) return result.data.items
                const seen = new Set(previous.map(item => item.id))
                return [...previous, ...result.data.items.filter(item => !seen.has(item.id))]
            })
            setNext(result.data.next)
        } catch (reason) {
            if (request !== generation.current) return
            failed.current = {cursor, append}
            setError(reason instanceof Error ? reason.message : '树洞加载失败。')
        } finally {
            if (request === generation.current) { active.current = null; setBusy(false) }
        }
    }, [fetchPage])
    useEffect(() => {
        setItems([])
        setNext(null)
        void load(initial, false)
        return () => { generation.current++; active.current?.abort() }
    }, [initial, load])
    return {items, busy, error, next, refresh: () => load(initial, false),
        more: () => next !== null && load(next, true), retry: () => load(failed.current.cursor, failed.current.append)}
}

function itemsHavePostShape(items: unknown[]): items is ForumPost[] {
    return items.length > 0 && items.every(item => Boolean(item && typeof item === 'object' &&
        'id' in item && 'tags' in item && 'first' in item))
}

const researchPageCache = new Map<string, {expires: number; value: Promise<unknown>}>()
let cachedResearchSource: TreeholeResearchAPI | undefined
let cachedResearchApi: TreeholeResearchAPI | undefined

function cachedResearch<T>(key: string, request: () => Promise<T>) {
    const current = researchPageCache.get(key)
    if (current && current.expires > Date.now()) return current.value as Promise<T>
    const value = request()
    researchPageCache.set(key, {expires: Date.now() + 20_000, value})
    value.catch(() => { if (researchPageCache.get(key)?.value === value) researchPageCache.delete(key) })
    return value
}

function api(): TreeholeResearchAPI {
    const research = window.research as TreeholeResearchAPI | undefined
    if (!research?.posts || !research.searchCandidates) throw new Error('树洞服务未就绪，请重新启动 FduNav。')
    if (cachedResearchSource === research && cachedResearchApi) return cachedResearchApi
    researchPageCache.clear()
    imageCache.clear()
    knownPosts.clear()
    cachedResearchSource = research
    cachedResearchApi = {
        ...research,
        posts: before => cachedResearch(`posts:${before ?? ''}`, () => research.posts(before)),
        searchCandidates: (query, accurate, offset, endTime) => cachedResearch(
            `search:${JSON.stringify([query, accurate, offset, endTime])}`,
            () => research.searchCandidates(query, accurate, offset, endTime)),
        floors: (id, offset) => cachedResearch(`floors:${id}:${offset}`, () => research.floors(id, offset))
    }
    return cachedResearchApi!
}

function When({time}: {time: string}) {
    const {formatText, theme} = useTreeholeTheme()
    const date = new Date(time)
    if (!Number.isFinite(date.getTime())) return null
    if (theme === 'guji') return <time dateTime={time}>{gujiTime(date.getTime())}</time>
    if (theme === 'terminal') return <time dateTime={time} title={date.toISOString()}>{Math.floor(date.getTime() / 1000)}</time>
    const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60_000))
    const label = minutes < 1 ? '刚刚' : minutes < 60 ? minutes + ' 分钟前' :
        minutes < 1440 ? Math.floor(minutes / 60) + ' 小时前' : date.toLocaleDateString('zh-CN')
    return <time dateTime={time} title={formatText(date.toLocaleString('zh-CN'))}>{formatText(label)}</time>
}

type RichPart = {kind: 'text'; value: string} | {kind: 'image'; src: string; alternatives?: string[]; alt: string; variant: 'emoji' | 'sticker' | 'image'}
const imageCache = new Map<string, Promise<string>>()
const knownPosts = new Map<number, ForumPost>()
const ImageViewerContext = createContext<(source: string, alt: string) => void>(() => {})

function rememberPosts(posts: ForumPost[]) {
    for (const post of posts) knownPosts.set(post.id, post)
}

function safeImageUrl(value: string) {
    const input = value.trim().replace(/&amp;/g, '&')
    if (input.startsWith('data:image/')) return input
    try {
        const url = new URL(input, 'https://forum.fduhole.com')
        const allowedHost = url.hostname === 'fduhole.com' || url.hostname.endsWith('.fduhole.com')
        if (url.protocol === 'http:' && allowedHost) url.protocol = 'https:'
        if (url.protocol !== 'https:' || !allowedHost || url.username || url.password || url.port) return null
        return url.href
    } catch { return null }
}

function richParts(text: string) {
    const root = document.createElement('template')
    root.innerHTML = text
    const parts: RichPart[] = []
    const addPhoto = (values: string[], alt: string) => {
        const sources = new Set(values.map(safeImageUrl).filter((src): src is string => !!src))
        for (const src of [...sources]) {
            if (!src.startsWith('https://image.fduhole.com/')) continue
            const url = new URL(src)
            const file = /^(.*?)(?:\.(md|th))?(\.(?:png|jpe?g|gif|webp|avif))$/i.exec(url.pathname)
            if (file) for (const suffix of ['', '.md', '.th']) {
                url.pathname = file[1] + suffix + file[3]
                sources.add(url.href)
            }
        }
        const [src, ...alternatives] = sources
        if (src) parts.push({kind: 'image', src, alternatives, alt, variant: 'image'})
        return !!src
    }
    const addPlainText = (value: string) => {
        for (const token of splitLocalStickers(value)) {
            if (token.source) {
                parts.push({kind: 'image', src: token.source, alt: token.alt || '表情包', variant: 'sticker'})
            } else if (token.text) {
                for (const part of splitLocalEmojis(token.text)) {
                    if (part.source) parts.push({kind: 'image', src: part.source, alt: '表情', variant: 'emoji'})
                    else if (part.text) parts.push({kind: 'text', value: part.text})
                }
            }
        }
    }
    const addText = (value: string) => {
        if (!value) return
        const pattern = /(\[)?!\[([^\]]*)\]\(((?:[^\s()]|\([^()\s]*\))+)(?:\s+["'][^)]*?["'])?\)(?:\]\(((?:[^\s()]|\([^()\s]*\))+)\))?/g
        let cursor = 0
        for (const match of value.matchAll(pattern)) {
            const start = match.index ?? 0
            if (start > cursor) addPlainText(value.slice(cursor, start))
            const [, , alt, src, linked] = match
            const sticker = localStickerFromImage(alt, src)
            if (sticker) {
                parts.push({kind: 'image', src: sticker.source, alt: alt || sticker.id, variant: 'sticker'})
            } else {
                const local = localEmojiFromImage(alt, src)
                if (local) parts.push({kind: 'image', src: local, alt: alt || '表情', variant: 'emoji'})
                else if (!addPhoto(linked && /\.(?:png|jpe?g|gif|webp|avif)(?:[?#]|$)/i.test(linked) ? [src, linked] : [src], alt || '图片')) parts.push({kind: 'text', value: match[0]})
            }
            cursor = start + match[0].length
        }
        if (cursor < value.length) addPlainText(value.slice(cursor))
    }
    const walk = (node: Node) => {
        if (node.nodeType === Node.TEXT_NODE) { addText(node.textContent ?? ''); return }
        if (!(node instanceof HTMLElement)) return
        if (node.tagName === 'SCRIPT' || node.tagName === 'STYLE') return
        if (node.tagName === 'IMG') {
            const rawSources = [
                node.getAttribute('data-original'), node.getAttribute('data-src'), node.getAttribute('data-lazy-src'),
                node.getAttribute('data-url'), node.getAttribute('src')
            ].filter((value): value is string => Boolean(value))
            const alt = node.getAttribute('alt') || node.getAttribute('title') || '图片'
            const linked = node.closest('a[href]')?.getAttribute('href')
            if (linked && /\.(?:png|jpe?g|gif|webp|avif)(?:[?#]|$)/i.test(linked)) rawSources.push(linked)
            for (const element of [node, ...node.closest('picture')?.querySelectorAll('source') ?? []]) {
                const set = element.getAttribute('data-srcset') || element.getAttribute('srcset') || ''
                for (const entry of set.split(/,\s*(?=(?:https?:)?\/)/i)) {
                    const src = entry.trim().split(/\s+/)[0]
                    if (src && !src.startsWith('data:')) rawSources.push(src)
                }
            }
            const sticker = localStickerFromImage(alt, ...rawSources)
            if (sticker) {
                parts.push({kind: 'image', src: sticker.source, alt: alt || sticker.id, variant: 'sticker'})
                return
            }
            const local = rawSources.map(raw => localEmojiFromImage(alt, raw)).find(Boolean) ?? localEmojiFromImage(alt, '')
            if (local) {
                parts.push({kind: 'image', src: local, alt, variant: 'emoji'})
                return
            }
            const real = rawSources.filter(s => !s.startsWith('data:'))
            addPhoto(real.some(s => safeImageUrl(s)) ? real : rawSources, alt)
            return
        }
        if (node.tagName === 'BR') { parts.push({kind: 'text', value: '\n'}); return }
        for (const child of node.childNodes) walk(child)
        if (/^(P|DIV|LI|BLOCKQUOTE|TR|H[1-6])$/.test(node.tagName)) parts.push({kind: 'text', value: '\n'})
    }
    for (const child of root.content.childNodes) walk(child)
    while (parts.at(-1)?.kind === 'text') {
        const tail = parts.at(-1)
        if (!tail || tail.kind !== 'text' || tail.value) break
        parts.pop()
    }
    return parts
}

function loadTreeholeImage(source: string) {
    const cached = imageCache.get(source)
    if (cached) return cached
    const loading = api().image(source).then(async result => {
        if (!result.ok) throw new Error(result.error)
        if (typeof result.data !== 'string' || !result.data.startsWith('data:image/')) throw new Error('宿主未返回图片数据。')
        const probe = new Image()
        probe.src = result.data
        try { await probe.decode() } catch { throw new Error('无法解码图片。') }
        return result.data
    })
    loading.catch(() => { if (imageCache.get(source) === loading) imageCache.delete(source) })
    imageCache.set(source, loading)
    return loading
}

function TreeholeImage({source, alternatives, alt, variant}: {source: string; alternatives?: string[]; alt: string; variant: 'emoji' | 'sticker' | 'image'}) {
    const {formatText} = useTreeholeTheme()
    const openImage = useContext(ImageViewerContext)
    const [attempt, setAttempt] = useState(0)
    const [resolved, setResolved] = useState('')
    const [error, setError] = useState('')
    const local = variant !== 'image'
    const src = local ? source : resolved
    useEffect(() => {
        if (local) return
        let active = true
        const candidates = [source, ...alternatives ?? []]
        // Prefer the same decoded rendition that worked in another view.
        const ordered = [...candidates.filter(s => imageCache.has(s)), ...candidates.filter(s => !imageCache.has(s))]
        void (async () => {
            let reason = '图片读取失败。'
            for (const candidate of ordered) {
                if (!active) return
                try {
                    let value: string
                    if (candidate.startsWith('data:image/')) {
                        const img = new Image(); img.src = candidate; await img.decode()
                        value = candidate
                    } else value = await loadTreeholeImage(candidate)
                    if (active) setResolved(value)
                    return
                } catch (e) {
                    if (e instanceof Error && (candidate === source || !reason.includes('图片类型无法识别'))) reason = e.message
                }
            }
            if (active) setError(reason)
        })()
        return () => { active = false }
    }, [attempt, source, alternatives, local])
    if (error) return <button type="button" className="hole-image-error" title={formatText(error) + (source.startsWith('https:') ? '\n' + source.split(/[?#]/)[0] : '')} onClick={event => {
        event.stopPropagation(); setError(''); setResolved(''); setAttempt(value => value + 1)
    }}>{formatText(error.includes('图片类型无法识别') ? '宿主未识别图片格式，点击重试' : alt + '加载失败，点击重试')}</button>
    if (!src) return <span className="hole-image-placeholder" role="status" aria-label={formatText('正在加载图片')}/>
    const className = 'hole-inline-image hole-image-trigger' + (variant === 'image' ? '' : ' hole-local-' + variant)
    return <img key={attempt} className={className} src={src} alt={alt} decoding="async"
        onClick={event => { event.stopPropagation(); openImage(src, alt) }} onError={() => setError('无法解码图片。')}/>
}

function RichText({text, editorial = false, preview}: {text: string; editorial?: boolean; preview?: string}) {
    const {theme, formatText} = useTreeholeTheme()
    const parts = useMemo(() => {
        const detail = richParts(text)
        if (!preview || preview === text) return detail
        const photos = richParts(preview).filter(part => part.kind === 'image' && part.variant === 'image')
        // Only borrow renditions of the same floor's image; never pair photos by their position.
        for (const part of detail) {
            if (part.kind !== 'image' || part.variant !== 'image') continue
            const candidates = new Set([part.src, ...part.alternatives ?? []])
            const matches = photos.filter(photo => photo.kind === 'image' &&
                [photo.src, ...photo.alternatives ?? []].some(src => src.startsWith('https:') && candidates.has(src)))
            if (matches.length !== 1 || matches[0].kind !== 'image') continue
            for (const src of [matches[0].src, ...matches[0].alternatives ?? []]) candidates.add(src)
            candidates.delete(part.src)
            part.alternatives = [...candidates]
        }
        return detail
    }, [text, preview])
    if (theme === 'broadsheet' && editorial) {
        const photos: Array<Extract<RichPart, {kind: 'image'}>> = []
        const inlineParts: RichPart[] = []
        for (const part of parts) {
            if (part.kind === 'image' && part.variant === 'image') photos.push(part)
            else inlineParts.push(part)
        }
        if (photos.length) {
            const plainLength = inlineParts.reduce((sum, part) => sum + (part.kind === 'text' ? part.value.trim().length : 2), 0)
            const wrap = photos.length === 1 && plainLength >= 28
            return <span className="hole-rich-text hole-rich-editorial">
                {photos.length === 1
                    ? <figure className="hole-news-figure is-single" data-wrap={wrap ? 'true' : 'false'}>
                        <TreeholeImage key={JSON.stringify([photos[0].src, photos[0].alternatives])} source={photos[0].src} alternatives={photos[0].alternatives} alt={photos[0].alt} variant="image"/>
                        <figcaption className="hole-news-caption">{'图｜' + (photos[0].alt && photos[0].alt !== '图片' ? photos[0].alt : '现场图版')}</figcaption>
                    </figure>
                    : <div className="hole-news-gallery" data-count={photos.length}>{photos.map((photo, index) => <figure key={JSON.stringify([index, photo.src, photo.alternatives])} className="hole-news-figure">
                        <TreeholeImage source={photo.src} alternatives={photo.alternatives} alt={photo.alt} variant="image"/>
                        <figcaption className="hole-news-caption">{'图' + (index + 1) + (photo.alt && photo.alt !== '图片' ? ' · ' + photo.alt : '')}</figcaption>
                    </figure>)}</div>}
                {inlineParts.map((part, index) => part.kind === 'image'
                    ? <TreeholeImage key={JSON.stringify([index, part.src, part.alternatives])} source={part.src} alternatives={part.alternatives} alt={part.alt} variant={part.variant}/>
                    : <span key={index}>{formatText(part.value)}</span>)}
            </span>
        }
    }
    return <span className="hole-rich-text">{parts.map((part, index) => part.kind === 'image'
        ? <TreeholeImage key={JSON.stringify([index, part.src, part.alternatives])} source={part.src} alternatives={part.alternatives} alt={part.alt} variant={part.variant}/>
        : <span key={index}>{theme === 'guji' ? <GujiProse text={formatText(part.value)}/> : formatText(part.value)}</span>)}</span>
}

function ImageLightbox({image, close}: {image: {source: string; alt: string} | null; close: () => void}) {
    const {formatText} = useTreeholeTheme()
    useEffect(() => {
        if (!image) return
        const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') close() }
        document.addEventListener('keydown', onKeyDown)
        return () => document.removeEventListener('keydown', onKeyDown)
    }, [close, image])
    if (!image) return null
    return <div className="hole-lightbox" role="dialog" aria-modal="true" aria-label={formatText('图片预览')}
        onClick={event => { if (event.target === event.currentTarget) close() }}>
        <img src={image.source} alt={image.alt} onClick={close}/>
    </div>
}

function withoutLeadingReplyReference(text: string) {
    const root = document.createElement('template')
    root.innerHTML = text
    const walker = document.createTreeWalker(root.content, NodeFilter.SHOW_TEXT)
    let node: Node | null
    while ((node = walker.nextNode())) {
        const value = node.textContent ?? ''
        const cleaned = value.replace(/^\s*(?:##\d+\s*)+/, '')
        if (cleaned !== value) {
            node.textContent = cleaned
            break
        }
        if (value.trim()) break
    }
    return root.innerHTML || text.replace(/^\s*(?:##\d+\s*)+/, '')
}

function Tags({tags, selected = [], onTagClick}: {
    tags: string[]; selected?: string[]; onTagClick?: (tag: string) => void
}) {
    const {formatText, theme} = useTreeholeTheme()
    return <span className="hole-tags">{tags.map(tag => {
        const interested = selected.some(value => value.toLowerCase() === tag.toLowerCase())
        const label = theme === 'guji' ? <GujiProse text={formatText(tag)}/> : formatText(tag)
        if (!onTagClick) return <span key={tag} data-tone={tag.codePointAt(0)! % 4}>{label}</span>
        return <button type="button" key={tag} className={'hole-tag-button' + (interested ? ' is-interest' : '')} data-tone={tag.codePointAt(0)! % 4}
            aria-label={formatText('查看包含标签' + tag + '的帖子')} title={formatText(interested ? '已喜欢，查看相关帖子' : '查看包含此标签的帖子')}
            onClick={event => { event.stopPropagation(); onTagClick(tag) }}>{label}</button>
    })}</span>
}

function PageStatus({busy, error, empty, more, retry, load, onSettings, manual = false}: {
    busy: boolean; error: string; empty: string; more: boolean; retry: () => void; load: () => void; onSettings: () => void; manual?: boolean
}) {
    const {theme, formatText} = useTreeholeTheme()
    const end = useRef<HTMLDivElement>(null)
    const latestLoad = useRef(load)
    latestLoad.current = load
    useEffect(() => {
        if (busy || error || !more || manual || !end.current) return
        const observer = new IntersectionObserver(entries => {
            if (entries.some(entry => entry.isIntersecting)) {
                observer.disconnect()
                latestLoad.current()
            }
        }, {root: end.current.closest('.hole-scroll'), rootMargin: theme === 'guji' ? '0px 0px 0px 450px' : '0px 0px 450px 0px'})
        observer.observe(end.current)
        return () => observer.disconnect()
    }, [busy, error, more, load, theme, manual])
    if (busy) return <p className="hole-status hole-loading" role="status">{theme === 'guji' ? '展卷中' : theme === 'terminal' ? '[io] reading…' : formatText('正在加载…')}</p>
    if (error) return <div className="hole-status"><p role="alert">{formatText(error)}</p>
        <button className="secondary-button" onClick={retry}>{formatText('重试')}</button>{/登录|凭据|认证/.test(error) &&
            <button className="primary-button" onClick={onSettings}>{formatText('前往旦挞设置')}</button>}</div>
    if (more && manual) return <div className="hole-status"><button type="button" className="secondary-button" onClick={load}>{formatText('加载更早的帖子')}</button></div>
    if (more) return <div ref={end} className="hole-status" aria-hidden="true"/>
    return empty ? <p className="hole-status">{formatText(empty)}</p> : theme === 'terminal' ? <p className="hole-cli-eof">EOF</p> : null
}

const authorName = (name: string) => name === '洞主' ? 'DZ' : name
const displayAuthor = (name: string, garyArmy: boolean) => garyArmy ? 'Gary' : authorName(name)
function isGujiOwner(name: string, firstAuthor?: string) {
    return name === '洞主' || name === 'DZ' || (!!name && name !== '匿名' && name === firstAuthor)
}
function GujiSignature({name, owner, garyArmy}: {name: string; owner: boolean; garyArmy: boolean}) {
    return <span className="hole-signature">
        <GujiSeal label={toGujiText(displayAuthor(name || '匿名', garyArmy))}/>
        {owner && <GujiSeal label="洞主" owner/>}
    </span>
}
function authorTone(name: string) {
    let hash = 0
    for (const character of name) hash = (hash * 31 + character.codePointAt(0)!) >>> 0
    return hash % 6
}

function PostCard({post, selectedTags, onTagClick, onOpenPost, garyArmy = false, newsTier}: {
    post: ForumPost; selectedTags: string[]; onTagClick: (tag: string) => void
    onOpenPost: (post: ForumPost, target?: HTMLElement) => void; garyArmy?: boolean; newsTier?: BroadsheetTier
}) {
    const {theme, formatText} = useTreeholeTheme()
    const terminal = theme === 'terminal'
    const tier = theme === 'broadsheet' ? (newsTier ?? 'standard') : undefined
    const guji = theme === 'guji'
    const longLead = tier === 'lead' && (post.first?.text.length ?? 0) >= 60
    const body = <>
        <span className="hole-text"><RichText text={post.first?.text || '查看帖子'} editorial/></span>
        {post.last && post.last.id !== post.first?.id && <span className="hole-reply"><span>{guji
            ? <><b className="hole-guji-step">{gujiFloorLabel(post.last.number, isGujiOwner(post.last.author, post.first?.author)).replace(/唱$/, '')}</b> <When time={post.last.created}/></>
            : <>{terminal && '↳ '}<strong className={garyArmy ? 'hole-gary-name' : 'hole-author-name'} data-tone={authorTone(post.last.author)}>{formatText(displayAuthor(post.last.author, garyArmy))}</strong> · <When time={post.last.created}/>{terminal ? ' :: ' : formatText('回复')} <b>{formatText(post.last.number + 'F')}</b></>}</span>
            <span><RichText text={withoutLeadingReplyReference(post.last.text)}/></span></span>}
    </>
    return <article className="hole-card hole-preview" role="button" tabIndex={0}
        data-news-tier={tier}
        style={tier ? {'--hole-news-size': broadsheetFontSize(post) + 'px'} as React.CSSProperties : undefined}
        data-news-long={longLead ? 'true' : undefined}
        onClick={event => {
            if ((event.target as Element).closest('.hole-tag-button')) return
            onOpenPost(post, event.currentTarget)
        }}
        onKeyDown={event => {
            if ((event.key === 'Enter' || event.key === ' ') && event.target === event.currentTarget) {
                event.preventDefault()
                onOpenPost(post, event.currentTarget)
            }
        }}>
        {terminal && <div className="hole-cli-command hole-cli-record">
            <b>#{post.id}</b><span><i>mtime</i> <When time={post.created}/></span>
            <span aria-label={'浏览数 ' + (post.views ?? '未知')}><i>read</i> {post.views ?? '?'}</span>
            <span aria-label={'回复数 ' + (post.replies ?? '未知')}><i>reply</i> {post.replies ?? '?'}</span>
        </div>}
        <Tags tags={post.tags} selected={selectedTags} onTagClick={onTagClick}/>
        {tier ? <NewsFold>{body}</NewsFold> : body}
        {!terminal && <span className="hole-meta"><span>{formatText('#' + post.id)}</span><When time={post.created}/>
            <span className="hole-counts"><span title={formatText('浏览数')} aria-label={formatText(post.views == null ? '浏览数未知' : post.views + ' 次浏览')}><Icon name="eye"/>{post.views == null ? '未知' : formatText(String(post.views))}</span>
                <span title={formatText('回复数')} aria-label={formatText(post.replies == null ? '回复数未知' : post.replies + ' 条回复')}><Icon name="chat"/>{post.replies == null ? '未知' : formatText(String(post.replies))}</span></span></span>}
        {guji && post.first && <GujiSignature name={post.first.author} owner garyArmy={garyArmy}/>}
    </article>
}

function formatCopyDate(time: string) {
    const date = new Date(time)
    if (!Number.isFinite(date.getTime())) return time
    const pad = (value: number) => String(value).padStart(2, '0')
    return `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

async function copyToClipboard(value: string) {
    if (navigator.clipboard?.writeText) {
        try { await navigator.clipboard.writeText(value); return true } catch {}
    }
    const textarea = document.createElement('textarea')
    textarea.value = value
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.append(textarea)
    textarea.select()
    let copied = false
    try { copied = document.execCommand('copy') } catch {}
    textarea.remove()
    return copied
}

function floorPlainText(text: string) {
    const parts = richParts(text)
    let removedReference = false
    const output = parts.map(part => {
        if (part.kind === 'image') return part.variant === 'image' ? '[图片]' : '[表情]'
        let value = part.value
        if (!removedReference && value.trim()) {
            value = value.replace(/^\s*(?:##\d+\s*)+/, '')
            removedReference = true
        }
        return value
    }).join('')
    return output.replace(/\r\n/g, '\n').replace(/[ \t]+\n/g, '\n').trim()
}

function floorCopyText(floor: ForumFloor) {
    const cleanText = floorPlainText(floor.text)
    return `${authorName(floor.author)} 于 ${formatCopyDate(floor.created)}\n${floor.number}F (##${floor.id})\n${cleanText}`
}

function Thread({post, back, onSettings, selectedTags, onTagClick, blocked, onBlockPost, garyArmy}: {
    post: ForumPost; back: () => void; onSettings: () => void; blocked: boolean; onBlockPost: () => void
    selectedTags: string[]; onTagClick: (tag: string) => void; garyArmy: boolean
}) {
    const {theme, formatText} = useTreeholeTheme()
    const fetchFloors = useCallback((offset: number) => api().floors(post.id, offset), [post.id])
    const page = usePages<ForumFloor, number>(0, fetchFloors)
    const [multi, setMulti] = useState(false)
    const [onlyDz, setOnlyDz] = useState(false)
    const [selectedFloors, setSelectedFloors] = useState<Set<number>>(new Set())
    const [copyNotice, setCopyNotice] = useState(false)
    const backButton = useRef<HTMLButtonElement>(null)
    const scroll = useRef<HTMLDivElement>(null)
    useEffect(() => { backButton.current?.focus() }, [])
    useEffect(() => { setSelectedFloors(new Set()) }, [post.id])
    const selectFloor = (id: number) => setSelectedFloors(current => {
        const next = new Set(current)
        if (next.has(id)) next.delete(id); else next.add(id)
        return next
    })
    const guji = theme === 'guji'
    const firstAuthor = post.first?.author ?? page.items.find(floor => floor.number === 0)?.author
    const isOwner = (floor: ForumFloor) => floor.number === 0 || isGujiOwner(floor.author, firstAuthor)
    const visibleFloors = onlyDz ? page.items.filter(floor => guji ? isOwner(floor) : floor.author === post.first?.author) : page.items
    const allSelected = multi && visibleFloors.length > 0 && visibleFloors.every(floor => selectedFloors.has(floor.id))
    const selectAll = () => setSelectedFloors(new Set(visibleFloors.map(floor => floor.id)))
    const copySelected = async () => {
        const value = page.items.filter(floor => selectedFloors.has(floor.id)).map(floorCopyText).join('\n\n')
        if (!value) return
        if (!await copyToClipboard(value)) return
        setSelectedFloors(new Set())
        setMulti(false)
        setCopyNotice(true)
    }
    useEffect(() => {
        if (!copyNotice) return
        const timer = window.setTimeout(() => setCopyNotice(false), 1400)
        return () => window.clearTimeout(timer)
    }, [copyNotice])
    function toggleOnlyDz() {
        setOnlyDz(value => !value)
        setSelectedFloors(new Set())
    }
    const terminal = theme === 'terminal'
    return <section className="hole-pane" aria-label={formatText('树洞帖子 #' + post.id)} onKeyDown={event => {
        if (event.key === 'Escape') { if (multi) setMulti(false); else back() }
    }}>
        <header className="hole-head hole-thread-head"><button type="button" className="icon-button hole-back" ref={backButton} onClick={back} aria-label={formatText('返回树洞列表')} title={formatText('返回列表')}><Icon name="chevron"/></button>
            <h1>{terminal ? `less /posts/${post.id}` : formatText('#' + post.id)}</h1>
            <div className="hole-thread-actions">
                <button type="button" className="hole-preference-button" onClick={() => {
                    if (!multi) { setMulti(true); return }
                    if (allSelected) setSelectedFloors(new Set()); else selectAll()
                }}>{terminal ? (multi ? allSelected ? '[--none]' : '[--all]' : '[--select]') : formatText(multi ? allSelected ? '取消全选' : '全选' : '多选')}</button>
                {multi && <button type="button" className="hole-preference-button" disabled={!selectedFloors.size} onClick={() => void copySelected()}>{terminal ? '[yank]' : formatText('复制')}</button>}
                <button type="button" className="hole-preference-button" onClick={() => {
                    const target = scroll.current
                    if (!target) return
                    if (theme === 'guji') target.scrollTo({left: -target.scrollWidth, behavior: 'smooth'})
                    else target.scrollTo({top: target.scrollHeight, behavior: 'smooth'})
                }}>{terminal ? '[tail -G]' : formatText('跳转到底部')}</button>
                <button type="button" className="hole-preference-button" aria-pressed={onlyDz} onClick={toggleOnlyDz}>{terminal ? '[--dz-only]' : formatText('只看DZ')}</button>
                <button type="button" className="hole-preference-button is-negative hole-thread-block-button" aria-pressed={blocked} onClick={onBlockPost}>{terminal ? (blocked ? '[unmute]' : '[--mute]') : formatText(blocked ? '已屏蔽' : '屏蔽帖子')}</button>
            </div>
        </header>
        <div ref={scroll} className="hole-scroll"><div className="hole-stream">
            <Tags tags={post.tags} selected={selectedTags} onTagClick={onTagClick}/>
            {visibleFloors.map(floor => {
                const selected = selectedFloors.has(floor.id)
                const content = <>
                    {floor.quote && <blockquote>
                        {!guji && <strong className={garyArmy ? 'hole-gary-name' : 'hole-author-name'} data-tone={authorTone(floor.quote.author)}>{formatText(displayAuthor(floor.quote.author, garyArmy))}</strong>}
                        <span><RichText text={withoutLeadingReplyReference(floor.quote.text)}/></span>
                        {guji && <GujiSignature name={floor.quote.author} owner={isGujiOwner(floor.quote.author, firstAuthor)} garyArmy={garyArmy}/>}
                    </blockquote>}
                    <p className="hole-text"><RichText text={withoutLeadingReplyReference(floor.text)} editorial
                        preview={floor.id === post.first?.id ? post.first.text : floor.id === post.last?.id ? post.last.text : undefined}/></p>
                </>
                return <article className={'hole-card hole-floor-card' + (multi ? ' is-selectable' : '') + (selected ? ' is-selected' : '')} key={floor.id}
                    data-news-span={theme === 'broadsheet' ? (floor.number === 0 ? 'opening' : floor.text.length > 160 || floor.quote ? 'wide' : 'short') : undefined}
                    role={multi ? 'button' : undefined} tabIndex={multi ? 0 : terminal ? -1 : undefined} aria-pressed={multi ? selected : undefined}
                    onClick={() => multi && selectFloor(floor.id)} onKeyDown={event => {
                        if (event.target === event.currentTarget && multi && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); selectFloor(floor.id) }
                    }}>
                    {terminal ? <div className="hole-cli-command hole-cli-record hole-cli-floor"><b>{String(floor.number).padStart(3,'0')}F</b>
                        <span><i>uid</i> {displayAuthor(floor.author, garyArmy)} {isOwner(floor) && <em>OP</em>}</span>
                        <span><i>ts</i> <When time={floor.created}/></span></div>
                        : guji ? <b className="hole-guji-step">{gujiFloorLabel(floor.number, isOwner(floor))}</b>
                        : <div className={'hole-author' + (garyArmy ? ' hole-gary-name' : '')} data-tone={authorTone(floor.author)}>{post.first?.author === floor.author && !garyArmy && authorName(floor.author) !== 'DZ' && <small>{formatText('DZ')}</small>}{formatText(displayAuthor(floor.author, garyArmy))}</div>}
                    {theme === 'broadsheet' ? <NewsFold>{content}</NewsFold> : content}
                    {!terminal && <footer className="hole-meta">{!guji && <span>{formatText(floor.number + 'F')}</span>}<When time={floor.created}/></footer>}
                    {guji && <GujiSignature name={floor.author} owner={isOwner(floor)} garyArmy={garyArmy}/>}
                </article>
            })}
            <PageStatus {...page} empty={visibleFloors.length ? '' : onlyDz ? '暂无楼主发言' : '暂无可显示的楼层'} more={page.next !== null}
                        load={page.more} onSettings={onSettings}/>
        </div></div>
        {copyNotice && <div className="hole-copy-notice" role="status">{formatText('复制完成')}</div>}
    </section>
}

function TagResults({tag, hidden, profile, filters, onPreference, onTagClick, onOpenPost, onBack, onSettings, garyArmy}: {
    tag: string; hidden: boolean; profile: ForumPreferences; filters: TreeholeFilters
    onPreference: (field: 'tags' | 'excluded', tag: string, add: boolean) => void
    onTagClick: (tag: string) => void; onOpenPost: (post: ForumPost, target?: HTMLElement) => void
    onBack: () => void; onSettings: () => void; garyArmy: boolean
}) {
    const {formatText} = useTreeholeTheme()
    const query = tag.trim()
    const normalized = query.toLowerCase()
    const fetchPage = useCallback(async (cursor: TagCursor | null, signal: AbortSignal) => {
        const service = api()
        const result = await readTagPage(service, query, cursor, knownPosts.values(), p => !postMatchesFilters(p, filters), signal)
        if (!result.ok) return result
        return {ok: true as const, data: {...result.data, items: await service.fillSearchCounts(result.data.items, signal)}}
    }, [filters, query])
    const page = usePages<ForumPost, TagCursor | null>(null, fetchPage)
    const sorted = useMemo(() => [...page.items].sort((a,b) => Date.parse(b.created) - Date.parse(a.created) || b.id - a.id), [page.items])
    const tiers = useMemo(() => assignBroadsheetTiers(sorted), [sorted])
    const interested = profile.tags.some(value => value.toLowerCase() === normalized)
    const excluded = profile.excluded.some(value => value.toLowerCase() === normalized)
    return <section className="hole-pane" hidden={hidden} aria-label={formatText('包含标签' + query + '的帖子')}>
        <header className="hole-head hole-tag-results-head">
            <button type="button" className="icon-button hole-back" onClick={onBack} aria-label={formatText('返回树洞列表')} title={formatText('返回列表')}><Icon name="chevron"/></button>
            <div className="hole-tag-results-title"><h1>{formatText(query)}</h1></div>
            <div className="hole-tag-actions" role="group" aria-label={formatText('标签偏好')}>
                <button type="button" className="hole-preference-button" aria-pressed={interested}
                    onClick={() => onPreference('tags', query, !interested)}>{formatText('喜欢')}</button>
                <button type="button" className="hole-preference-button is-negative" aria-pressed={excluded}
                    onClick={() => onPreference('excluded', query, !excluded)}>{formatText('不感兴趣')}</button>
            </div>
        </header>
        <div className="hole-scroll"><div className="hole-feed-layout"><div className="hole-feed-items">
                    {sorted.map(post => <PostCard key={post.id} post={post} selectedTags={profile.tags} onTagClick={onTagClick} onOpenPost={onOpenPost} garyArmy={garyArmy} newsTier={tiers.get(post.id)}/>)}
            <PageStatus {...page} empty={sorted.length ? '' : '没有找到包含此标签的帖子。'} more={page.next !== null} manual={page.next?.manual}
                load={page.more} onSettings={onSettings}/>
        </div></div></div>
    </section>
}

function SearchResults({query, profile, filters, onOpenPost, onTagClick, onBack, onSettings, garyArmy}: {
    query: string; profile: ForumPreferences; filters: TreeholeFilters
    onOpenPost: (post: ForumPost, target?: HTMLElement) => void; onTagClick: (tag: string) => void
    onBack: () => void; onSettings: () => void; garyArmy: boolean
}) {
    const {formatText} = useTreeholeTheme()
    const fetchPage = useCallback(async (offset: number, signal: AbortSignal): Promise<Result<ForumPage<ForumPost, number>>> => {
        const result = await api().searchCandidates(query, false, offset, null)
        signal.throwIfAborted()
        if (!result.ok) return result
        const items = result.data.items.filter(post => !postMatchesFilters(post, filters))
        return {ok: true, data: {items: await api().fillSearchCounts(items, signal), next: result.data.next}}
    }, [filters, query])
    const page = usePages<ForumPost, number>(0, fetchPage)
    const tiers = useMemo(() => assignBroadsheetTiers(page.items), [page.items])
    return <section className="hole-pane" aria-label={formatText('搜索' + query)}>
        <header className="hole-head hole-search-results-head"><button type="button" className="icon-button hole-back" onClick={onBack} aria-label={formatText('返回树洞列表')} title={formatText('返回列表')}><Icon name="chevron"/></button>
            <h1>{formatText('搜索')}</h1><span className="hole-search-query">{formatText(query)}</span></header>
        <div className="hole-scroll"><div className="hole-feed-layout"><div className="hole-feed-items">
            {page.items.map(post => <PostCard key={post.id} post={post} selectedTags={profile.tags} onTagClick={onTagClick} onOpenPost={onOpenPost} garyArmy={garyArmy} newsTier={tiers.get(post.id)}/>)}
            <PageStatus {...page} empty="没有找到匹配的帖子。" more={page.next !== null} load={page.more} onSettings={onSettings}/>
        </div></div></div>
    </section>
}

function TreeholeSettingsPanel({filters, onChange, onClose, onToggleMonitor, theme, setTheme}: {filters: TreeholeFilters; onChange: (next: TreeholeFilters) => void; onClose: () => void; onToggleMonitor: () => void; theme: TreeholeThemeId; setTheme: (theme: TreeholeThemeId) => void}) {
    const {formatText} = useTreeholeTheme()
    const [tags, setTags] = useState(filters.blockedTags)
    const [addingTag, setAddingTag] = useState(false)
    const [newTag, setNewTag] = useState('')
    const [sections, setSections] = useState<TreeholeSection[]>(filters.blockedSections)
    const tagInput = useRef<HTMLInputElement>(null)
    useEffect(() => { if (addingTag) requestAnimationFrame(() => tagInput.current?.focus()) }, [addingTag])
    const addTag = () => {
        const value = newTag.trim()
        if (!value) return
        setTags(current => [...new Set([...current, value])].slice(0, 100))
        setNewTag('')
        setAddingTag(false)
    }
    const save = () => {
        onChange({...filters, blockedTags: tags, blockedSections: sections})
        onClose()
    }
    return <div className="hole-settings-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
        <aside className="hole-settings" role="dialog" aria-modal="true" aria-labelledby="hole-settings-title">
            <header><h2 id="hole-settings-title">{formatText('树洞设置')}</h2><div className="hole-settings-head-actions"><button type="button" className="icon-button" aria-label={formatText('打开推荐仪表盘')} title={formatText('推荐仪表盘')} onClick={() => { onClose(); onToggleMonitor() }}><Icon name="dashboard"/></button><button type="button" className="icon-button" aria-label={formatText('关闭设置')} title={formatText('关闭')} onClick={onClose}><Icon name="close"/></button></div></header>
            <section className="hole-theme-settings"><h3>{formatText('界面皮肤')}</h3><div className="hole-theme-grid">{treeholeThemes.map(meta => <button type="button" key={meta.id} className={'hole-theme-card' + (theme === meta.id ? ' is-selected' : '')} aria-pressed={theme === meta.id} onClick={() => setTheme(meta.id)}>
                <span className="hole-theme-swatches">{meta.swatches.map(color => <i key={color} style={{backgroundColor: color}}/>)}</span><strong>{formatText(meta.name)}</strong>
            </button>)}</div></section>
            <label className="hole-switch"><input type="checkbox" checked={filters.hideStarTags} onChange={event => onChange({...filters, hideStarTags: event.target.checked})}/><span>{formatText('隐藏带 * 标签的帖子')}</span></label>
            <label className="hole-switch"><input type="checkbox" checked={filters.garyArmy} onChange={event => onChange({...filters, garyArmy: event.target.checked})}/><span>{formatText('Gary大军')}</span></label>
            <div className="hole-field"><span>{formatText('屏蔽标签')}</span><div className="hole-filter-tags">
                {tags.map(tag => <span className="hole-filter-tag" key={tag}>{formatText(tag)}<button type="button" className="icon-button" aria-label={formatText('移除屏蔽标签' + tag)} title={formatText('移除')} onClick={() => setTags(current => current.filter(value => value !== tag))}><Icon name="close"/></button></span>)}
            </div>
                {addingTag ? <div className="hole-add-filter-tag"><input ref={tagInput} value={newTag} onChange={event => setNewTag(event.target.value)} onKeyDown={event => { if (event.nativeEvent.isComposing) return; if (event.key === 'Enter') { event.preventDefault(); addTag() } if (event.key === 'Escape') setAddingTag(false) }} placeholder={formatText('输入标签')}/><button type="button" className="primary-button" onClick={addTag}>{formatText('添加')}</button><button type="button" className="icon-button" aria-label={formatText('取消添加标签')} title={formatText('取消')} onClick={() => setAddingTag(false)}><Icon name="close"/></button></div>
                    : <button type="button" className="secondary-button hole-add-filter-button" onClick={() => setAddingTag(true)}>{formatText('添加屏蔽标签')}</button>}
            </div>
            <div className="hole-field"><span>{formatText('屏蔽帖子')}</span><output className="hole-blocked-posts">{filters.blockedPosts.length ? formatText(filters.blockedPosts.map(value => '#' + value).join('，')) : formatText('暂无屏蔽帖子')}</output></div>
            <fieldset className="hole-fieldset"><legend>{formatText('“全部”栏目屏蔽类型')}</legend>
                {(Object.keys(treeholeSections) as TreeholeSection[]).map(section => <label key={section} className="hole-check"><input type="checkbox" checked={sections.includes(section)} onChange={event => setSections(current => event.target.checked ? [...current, section] : current.filter(value => value !== section))}/><span>{formatText(treeholeSections[section].name)}</span></label>)}
            </fieldset>
            <div className="hole-settings-actions"><button type="button" className="secondary-button" onClick={onClose}>{formatText('取消')}</button><button type="button" className="primary-button" onClick={save}>{formatText('保存')}</button></div>
        </aside>
    </div>
}

function ThemePicker({theme, setTheme, close}: {theme: TreeholeThemeId; setTheme: (theme: TreeholeThemeId) => void; close: () => void}) {
    const {formatText} = useTreeholeTheme()
    const picker = useRef<HTMLDivElement>(null)
    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') close() }
        const onPointerDown = (event: PointerEvent) => { if (picker.current && !picker.current.contains(event.target as Node)) close() }
        document.addEventListener('keydown', onKeyDown)
        document.addEventListener('pointerdown', onPointerDown)
        return () => { document.removeEventListener('keydown', onKeyDown); document.removeEventListener('pointerdown', onPointerDown) }
    }, [close])
    return <div ref={picker} className="hole-theme-picker" role="dialog" aria-label={formatText('主题皮肤')}>
        {treeholeThemes.map(meta => <button type="button" key={meta.id} className={'hole-theme-picker-item' + (theme === meta.id ? ' is-selected' : '')} aria-pressed={theme === meta.id} onClick={() => setTheme(meta.id)}>
            <span className="hole-theme-swatches">{meta.swatches.map(color => <i key={color} style={{backgroundColor: color}}/>)}</span><strong>{formatText(meta.name)}</strong>{theme === meta.id && <Icon name="check"/>}
        </button>)}
    </div>
}

export function TreeholePage({username, onSettings}: {username: string; onSettings: () => void}) {
    const [section, setSection] = useState<SectionChoice>()
    const [selected, setSelected] = useState<ForumPost | null>(null)
    const [tagQuery, setTagQuery] = useState<string | null>(null)
    const [searchQuery, setSearchQuery] = useState<string | null>(null)
    const [searchText, setSearchText] = useState('')
    const [mode, setMode] = useState<FeedMode>('recommended')
    const [showMonitor, setShowMonitor] = useState(false)
    const [showSettings, setShowSettings] = useState(false)
    const [showThemePicker, setShowThemePicker] = useState(false)
    const [theme, setThemeState] = useState<TreeholeThemeId>(() => readTheme(localStorage.getItem(themeStorageKey(username))))
    const [gujiPaper, setGujiPaperState] = useState<GujiPaperId>(() => readGujiPaper(localStorage.getItem(gujiPaperStorageKey(username))))
    const [broadsheetCols, setBroadsheetCols] = useState<'multi' | 'single'>('multi')
    const [zoom, setZoom] = useState(1)
    const [zoomNotice, setZoomNotice] = useState<number | null>(null)
    const [lightbox, setLightbox] = useState<{source: string; alt: string} | null>(null)
    const storageKey = 'fdunav:treehole:v1:' + username
    const filterKey = 'fdunav:treehole:filters:v1:' + username
    const [profile, setProfile] = useState(() => {
        try { return readPreferences(localStorage.getItem(storageKey)) } catch { return emptyPreferences() }
    })
    const [filters, setFilters] = useState<TreeholeFilters>(() => {
        try { return readFilters(localStorage.getItem(filterKey)) } catch { return emptyFilters() }
    })
    const currentProfile = useRef(profile)
    const historyKey = 'fdunav:treehole:clicks:v1:' + username
    const source = useMemo(() => {
        try { return new TreeholeBuffer(api, readHistory(localStorage.getItem(historyKey))) }
        catch { return new TreeholeBuffer(api, emptyHistory()) }
    }, [historyKey])
    const buffer = useMemo(() => section ? new TreeholeBuffer(api, source.history, section, source) : source, [section, source])
    const seen = useMemo(() => new Set<number>(), [buffer, filters])
    const fetchBatch = useCallback(async (cursor: FeedCursor | null, signal: AbortSignal) => {
        if (mode === 'recommended') buffer.search(currentProfile.current)
        const result = await loadFeedBatch(cursor, mode, () => currentProfile.current, buffer.read, signal, seen, buffer)
        signal.throwIfAborted()
        if (mode === 'recommended' && result.ok) {
            for (const post of result.data.items) seen.add(post.id)
        }
        if (!result.ok) return result
        return {...result, data: {...result.data, items: result.data.items.filter(post => !postMatchesFilters(post, filters, section))}}
    }, [filters, mode, buffer, seen, section])
    const feed = usePages<ForumPost, FeedCursor | null>(null, fetchBatch)
    useEffect(() => { buffer.preferences(profile) }, [buffer, profile])
    useEffect(() => {
        if (feed.busy || feed.error || selected || !feed.next) return
        const controller = new AbortController()
        void buffer.warm(feed.next, mode, controller.signal).catch(() => {})
        return () => controller.abort()
    }, [feed.next, feed.error, feed.busy, buffer, mode, selected])
    const changeZoom = useCallback((delta: number) => {
        setZoom(current => {
            const next = Math.min(1.8, Math.max(0.7, Number((current + delta).toFixed(1))))
            setZoomNotice(next)
            return next
        })
    }, [])
    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (!event.ctrlKey || event.altKey || event.metaKey || (event.target instanceof HTMLInputElement) || (event.target instanceof HTMLTextAreaElement)) return
            const increase = event.code === 'Equal' || event.code === 'NumpadAdd' || event.key === '+' || event.key === '='
            const decrease = event.code === 'Minus' || event.code === 'NumpadSubtract' || event.key === '-' || event.key === '_'
            if (!increase && !decrease) return
            event.preventDefault()
            changeZoom(decrease ? -0.1 : 0.1)
        }
        document.addEventListener('keydown', onKeyDown, true)
        return () => document.removeEventListener('keydown', onKeyDown, true)
    }, [changeZoom])
    useEffect(() => {
        const onWheel = (event: WheelEvent) => {
            if (!event.ctrlKey || !(event.target instanceof Element) || !event.target.closest('.treehole')) return
            event.preventDefault()
            changeZoom(event.deltaY < 0 ? 0.1 : -0.1)
        }
        document.addEventListener('wheel', onWheel, {capture: true, passive: false})
        return () => document.removeEventListener('wheel', onWheel, true)
    }, [changeZoom])
    useEffect(() => {
        if (zoomNotice === null) return
        const timeout = window.setTimeout(() => setZoomNotice(null), 1200)
        return () => window.clearTimeout(timeout)
    }, [zoomNotice])
    useEffect(() => {
        if (theme !== 'guji' || showSettings || showThemePicker || lightbox) return
        const onWheel = (event: WheelEvent) => {
            if (event.ctrlKey || Math.abs(event.deltaY) < Math.abs(event.deltaX)) return
            const target = event.target instanceof Element ? event.target.closest<HTMLElement>('.hole-scroll') : null
            if (!target) return
            event.preventDefault()
            const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? target.clientWidth : 1
            target.scrollLeft -= event.deltaY * unit
        }
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.ctrlKey || event.metaKey || event.altKey || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return
            if (!['ArrowLeft', 'ArrowRight', 'PageDown', 'PageUp'].includes(event.key)) return
            const target = document.querySelector<HTMLElement>('.treehole .hole-pane:not([hidden]) .hole-scroll')
            if (!target) return
            event.preventDefault()
            const amount = Math.max(240, target.clientWidth * 0.82)
            const direction = event.key === 'ArrowLeft' || event.key === 'PageDown' ? -1 : 1
            target.scrollBy({left: direction * amount, behavior: 'smooth'})
        }
        document.addEventListener('wheel', onWheel, {capture: true, passive: false})
        document.addEventListener('keydown', onKeyDown, true)
        return () => { document.removeEventListener('wheel', onWheel, true); document.removeEventListener('keydown', onKeyDown, true) }
    }, [theme, showSettings, showThemePicker, lightbox])
    const [cliPromptOpen, setCliPromptOpen] = useState(false)
    const [cliCmd, setCliCmd] = useState('')
    const [cliFeedback, setCliFeedback] = useState('')
    const cliHistory = useRef<string[]>([])
    const historyIndex = useRef(0)
    const cliPath = selected ? '~/treehole/posts/' + selected.id : tagQuery ? '~/treehole/tags/' + tagQuery : searchQuery ? '~/treehole/search' : '~/treehole'
    const cliInput = useRef<HTMLInputElement>(null)
    useEffect(() => {
        if (theme !== 'terminal') {
            setCliPromptOpen(false)
            setCliFeedback('')
        }
    }, [theme])
    useEffect(() => {
        if (!cliFeedback) return
        const timer = window.setTimeout(() => setCliFeedback(''), 2800)
        return () => window.clearTimeout(timer)
    }, [cliFeedback])
    useEffect(() => {
        if (theme !== 'terminal') return
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.ctrlKey || event.metaKey || event.altKey || showThemePicker || showSettings || lightbox || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement) return
            const root = document.querySelector<HTMLElement>('.treehole .hole-pane:not([hidden])')
            if (!root) return
            const cards = [...root.querySelectorAll<HTMLElement>('.hole-card')]
            const current = cards.findIndex(card => card.contains(document.activeElement))
            const activate = (index: number) => {
                const card = cards[(index + cards.length) % cards.length]
                if (!card) return
                card.focus({preventScroll: true})
                card.scrollIntoView({block: 'nearest', inline: 'nearest'})
            }
            if (event.key === 'j' || event.key === 'ArrowDown') { if (cards.length) activate(current < 0 ? 0 : current + 1); event.preventDefault(); return }
            if (event.key === 'k' || event.key === 'ArrowUp') { if (cards.length) activate(current < 0 ? cards.length - 1 : current - 1); event.preventDefault(); return }
            if (event.key === ':') {
                setCliPromptOpen(true); setCliCmd(''); setCliFeedback('')
                requestAnimationFrame(() => cliInput.current?.focus())
                event.preventDefault(); return
            }
            if (event.key === '/') {
                setSelected(null); setTagQuery(null); setSearchQuery(null)
                requestAnimationFrame(() => searchInput.current?.focus())
                event.preventDefault(); return
            }
            if (event.key === 'q') {
                root.querySelector<HTMLButtonElement>('.hole-back')?.click()
                if (selected || tagQuery || searchQuery) event.preventDefault()
                return
            }
            if (event.key === 'r' && !selected && !tagQuery && !searchQuery) { researchPageCache.clear(); buffer.refresh(); void feed.refresh(); event.preventDefault(); return }
            if (event.key === 'g' || event.key === 'G') {
                const scroll = root.querySelector<HTMLElement>('.hole-scroll')
                if (scroll) scroll.scrollTo({top: event.key === 'g' ? 0 : scroll.scrollHeight, behavior: 'smooth'})
                event.preventDefault()
            }
        }
        document.addEventListener('keydown', onKeyDown, true)
        return () => document.removeEventListener('keydown', onKeyDown, true)
    }, [theme, showThemePicker, showSettings, lightbox, selected, tagQuery, searchQuery, buffer, feed])
    const [storageError, setStorageError] = useState(false)
    const formatText = useMemo(() => theme === 'guji' ? toGujiText : (text: string) => text, [theme])
    const setTheme = useCallback((next: TreeholeThemeId) => {
        setThemeState(next)
        try { localStorage.setItem(themeStorageKey(username), next); setStorageError(false) }
        catch { setStorageError(true) }
    }, [username])
    const cycleGujiPaper = useCallback(() => {
        const index = gujiPapers.findIndex(paper => paper.id === gujiPaper)
        const next = gujiPapers[(index + 1) % gujiPapers.length].id
        setGujiPaperState(next)
        try { localStorage.setItem(gujiPaperStorageKey(username), next); setStorageError(false) }
        catch { setStorageError(true) }
    }, [gujiPaper, username])
    function save(next: ForumPreferences) {
        currentProfile.current = next
        setProfile(next)
        try { localStorage.setItem(storageKey, JSON.stringify(next)); setStorageError(false) }
        catch { setStorageError(true) }
    }
    function saveFilters(next: TreeholeFilters) {
        setFilters(next)
        try { localStorage.setItem(filterKey, JSON.stringify(next)); setStorageError(false) }
        catch { setStorageError(true) }
    }
    function setTag(field: 'tags' | 'excluded', tag: string, add: boolean) {
        const other = field === 'tags' ? 'excluded' : 'tags'
        const remove = (tags: string[]) => tags.filter(item => item.toLowerCase() !== tag.toLowerCase())
        const selected = remove(profile[field])
        if (add) selected.push(tag)
        save({...profile, [field]: selected, [other]: add ? remove(profile[other]) : profile[other]})
    }
    const opener = useRef<HTMLElement | null>(null)
    const searchInput = useRef<HTMLInputElement>(null)
    const closeLightbox = useCallback(() => setLightbox(null), [])
    const openLightbox = useCallback((source: string, alt: string) => setLightbox({source, alt}), [])
    function openTag(tag: string) {
        opener.current = null; setSelected(null); setSearchQuery(null); setTagQuery(tag)
    }
    function openPost(post: ForumPost, target: HTMLElement | null = null) {
        rememberPosts([post])
        opener.current = target; buffer.opened(post)
        const {recent, older, mass} = buffer.history
        try { localStorage.setItem(historyKey, JSON.stringify({recent, older, mass: [...mass]})) } catch { setStorageError(true) }
        setSelected(post)
    }
    function toggleBlockedPost(id: number) {
        const blockedPosts = filters.blockedPosts.includes(id) ? filters.blockedPosts.filter(value => value !== id) : [...filters.blockedPosts, id]
        saveFilters({...filters, blockedPosts})
    }
    function submitSearch() {
        const value = searchText.trim()
        if (!value) return
        setSelected(null)
        setTagQuery(null)
        setSearchQuery(value)
    }
    function runCliCommand(raw: string) {
        const trimmed = raw.trim().replace(/^:/, '')
        setCliPromptOpen(false)
        setCliCmd('')
        if (!trimmed) return
        if (raw.trim() !== cliHistory.current.at(-1)) cliHistory.current = [...cliHistory.current.slice(-39), raw.trim()]
        historyIndex.current = cliHistory.current.length
        if (trimmed === 'pwd') { setCliFeedback(cliPath); return }
        if (trimmed === 'ls') { setSelected(null); setTagQuery(null); setSearchQuery(null); setCliFeedback('ls ~/treehole'); return }
        if (trimmed === 'q' || trimmed === 'quit' || trimmed === 'exit' || trimmed === 'cd ..') {
            if (selected) setSelected(null)
            else if (tagQuery) setTagQuery(null)
            else if (searchQuery) setSearchQuery(null)
            else setCliFeedback('already at ~/treehole')
            return
        }
        if (trimmed === 'r' || trimmed === 'reload' || trimmed === 'sync' || trimmed === 'refresh') {
            researchPageCache.clear(); buffer.refresh(); void feed.refresh()
            setCliFeedback('synced ~/treehole')
            return
        }
        if (trimmed === 'conf' || trimmed === 'config' || trimmed === 'set' || trimmed === 'settings') {
            setShowSettings(true); return
        }
        if (trimmed === 'top' || trimmed === 'g' || trimmed === 'bottom' || trimmed === 'bot' || trimmed === 'G') {
            const scroll = document.querySelector<HTMLElement>('.treehole .hole-pane:not([hidden]) .hole-scroll')
            if (scroll) scroll.scrollTo({top: trimmed === 'top' || trimmed === 'g' ? 0 : scroll.scrollHeight, behavior: 'smooth'})
            return
        }
        if (trimmed === 'help' || trimmed === '?') {
            setCliFeedback('pwd  ls  grep  sort  theme  conf  sync  cd ..')
            return
        }
        const themeMatch = trimmed.match(/^(?:theme|skin)\s+(\S+)$/i)
        if (themeMatch) {
            const target = readTheme(themeMatch[1].toLowerCase())
            if (target === themeMatch[1].toLowerCase()) { setTheme(target); setCliFeedback('theme -> ' + target) }
            else setCliFeedback('unknown theme (default|guji|broadsheet|terminal)')
            return
        }
        const sortMatch = trimmed.match(/^(?:sort|mode)\s+(\S+)$/i)
        if (sortMatch) {
            const next = {rec: 'recommended', recommended: 'recommended', new: 'latest-posts', latest: 'latest-posts', reply: 'latest-replies', replies: 'latest-replies'}[sortMatch[1].toLowerCase()] as FeedMode | undefined
            if (next) { setMode(next); setCliFeedback('sort -> ' + next) }
            else setCliFeedback('sort options: rec | new | reply')
            return
        }
        const searchBody = trimmed.startsWith('/') ? trimmed.slice(1).trim()
            : trimmed.startsWith('grep ') ? trimmed.slice(5).trim()
            : /^(?:##|#)?\d+$/.test(trimmed) ? (trimmed.startsWith('#') ? trimmed : '#' + trimmed)
            : ''
        if (searchBody) {
            setSelected(null); setTagQuery(null); setSearchText(searchBody); setSearchQuery(searchBody)
            return
        }
        setCliFeedback('command not found: ' + trimmed + ' (try :help)')
    }
    const terminal = theme === 'terminal'
    const feedTiers = useMemo(() => assignBroadsheetTiers(feed.items), [feed.items])
    const renderedFeedItems = feed.items.map(post => <PostCard key={post.id} post={post} selectedTags={profile.tags} onTagClick={openTag} onOpenPost={openPost} garyArmy={filters.garyArmy} newsTier={feedTiers.get(post.id)}/>)
    const gujiPaperMeta = gujiPapers.find(paper => paper.id === gujiPaper) ?? gujiPapers[0]
    return <TreeholeThemeContext.Provider value={{theme, formatText}}><ImageViewerContext.Provider value={openLightbox}><div className="treehole" lang={theme === 'guji' ? 'zh-HK' : undefined} data-hole-theme={theme} data-guji-paper={theme === 'guji' ? gujiPaper : undefined} data-broadsheet-cols={theme === 'broadsheet' ? broadsheetCols : undefined} style={{'--hole-text-scale': zoom, '--hole-tag-scale': zoom, '--guji-face': theme === 'guji' ? gujiFace : undefined} as React.CSSProperties}>
        <section className="hole-pane" hidden={!!selected || !!tagQuery || !!searchQuery} aria-label={formatText('树洞列表')}>
            <header className="hole-head hole-feed-head" data-edition={new Date().toISOString().slice(0, 10).replaceAll('-', '.')}><div className="hole-brand"><h1>{terminal ? `${username || 'fduer'}@fduhole:~$ treehole` : formatText('树洞')}</h1><div className="hole-search-form" role="search"><button type="button" className="hole-search-submit" aria-label={formatText('搜索')} title={formatText('搜索')} onClick={submitSearch}><Icon name="search"/></button><input ref={searchInput} value={searchText} onChange={event => setSearchText(event.target.value)} onKeyDown={event => { if (event.nativeEvent.isComposing) return; if (event.key === 'Enter') { event.preventDefault(); submitSearch() } }} placeholder={formatText(terminal ? 'pattern | #id | ##floor' : '搜索关键词')} aria-label={formatText('搜索树洞')}/></div></div>
                <div className="hole-modes" role="group" aria-label={formatText('帖子排序')}>
                    <button type="button" title={formatText('推荐')} aria-pressed={mode === 'recommended'} onClick={() => setMode('recommended')}>{terminal ? '--rec' : formatText('推荐')}</button>
                    <button type="button" title={formatText('最新帖')} aria-pressed={mode === 'latest-posts'} onClick={() => setMode('latest-posts')}>{terminal ? '--new' : formatText('最新帖')}</button>
                    <button type="button" title={formatText('最新回复')} aria-pressed={mode === 'latest-replies'} onClick={() => setMode('latest-replies')}>{terminal ? '--reply' : formatText('最新回复')}</button>
                </div>
                {theme === 'guji' && <button type="button" className="hole-guji-paper-toggle" title="切換紙張色調" aria-label={'切換紙張色調，目前：' + gujiPaperMeta.label} onClick={cycleGujiPaper}>{gujiPaperMeta.label}</button>}
                {theme === 'broadsheet' && <button type="button" className="hole-column-toggle" aria-pressed={broadsheetCols === 'single'} onClick={() => setBroadsheetCols(value => value === 'multi' ? 'single' : 'multi')}>{formatText(broadsheetCols === 'multi' ? '多栏' : '单栏')}</button>}
                <div className="hole-theme-control"><button type="button" className="icon-button" title={formatText('主题皮肤')} aria-label={formatText('切换主题')} aria-expanded={showThemePicker} onClick={() => setShowThemePicker(value => !value)}>{terminal ? '[:theme]' : <Icon name="sparkles"/>}</button>{showThemePicker && <ThemePicker theme={theme} setTheme={setTheme} close={() => setShowThemePicker(false)}/>}</div>
                <button type="button" className="icon-button hole-settings-button" title={formatText('树洞设置')} aria-label={formatText('树洞设置')} aria-pressed={showSettings} onClick={() => setShowSettings(value => !value)}>{terminal ? '[:conf]' : <Icon name="settings"/>}</button>
                <button type="button" className="icon-button" title={formatText('刷新帖子')} aria-label={formatText('刷新帖子')} disabled={feed.busy} onClick={() => {
                    researchPageCache.clear()
                    buffer.refresh()
                    void feed.refresh()
                }}>{terminal ? '[:sync]' : <Icon name="refresh"/>}</button></header>
            <TreeholeSections username={username} section={section} select={setSection}/>
            {showMonitor && <div className="hole-monitor-panel"><TreeholeMonitor buffer={buffer} recommended={mode === 'recommended'} profile={profile} cursor={feed.busy || feed.error ? null : feed.next} seen={seen}/></div>}
            <div key={section ?? 'all'} className="hole-scroll"><div className="hole-feed-layout">
                {storageError && <p className="hole-status" role="alert">{formatText('偏好暂时仅在本次浏览生效。')}</p>}
                <div className="hole-feed-items">
                    {renderedFeedItems}
                    <PageStatus {...feed} empty={feed.items.length ? '' : mode === 'recommended' ? '这批帖子没有符合当前偏好的内容。' : '暂无树洞帖子'} more={feed.next !== null} load={feed.more} onSettings={onSettings}/>
                </div>
            </div></div>
        </section>
        {tagQuery && <TagResults key={tagQuery} tag={tagQuery} hidden={!!selected} profile={profile} filters={filters} garyArmy={filters.garyArmy} onPreference={setTag} onTagClick={openTag} onOpenPost={openPost} onSettings={onSettings} onBack={() => { setTagQuery(null); requestAnimationFrame(() => opener.current?.focus({preventScroll: true})) }}/>}
        {searchQuery && !selected && <SearchResults key={searchQuery} query={searchQuery} profile={profile} filters={filters} garyArmy={filters.garyArmy} onOpenPost={openPost} onTagClick={openTag} onSettings={onSettings} onBack={() => { setSearchQuery(null); requestAnimationFrame(() => searchInput.current?.focus({preventScroll: true})) }}/>}
        {selected && <Thread key={selected.id} post={selected} selectedTags={profile.tags} garyArmy={filters.garyArmy} blocked={filters.blockedPosts.includes(selected.id)} onBlockPost={() => toggleBlockedPost(selected.id)} onTagClick={openTag} onSettings={onSettings} back={() => { setSelected(null); requestAnimationFrame(() => opener.current?.focus({preventScroll: true})) }}/>}
        {showSettings && <TreeholeSettingsPanel filters={filters} onChange={saveFilters} onClose={() => setShowSettings(false)} onToggleMonitor={() => setShowMonitor(value => !value)} theme={theme} setTheme={setTheme}/>}
        {terminal && <footer className="hole-terminal-help">
            {cliPromptOpen
                ? <div className="hole-cli-cmdline"><span>:</span><input ref={cliInput} value={cliCmd} onChange={event => setCliCmd(event.target.value)} onKeyDown={event => {
                    if (event.nativeEvent.isComposing) return
                    if (event.key === 'Escape') { event.preventDefault(); setCliPromptOpen(false); setCliCmd('') }
                    else if (event.key === 'Enter') { event.preventDefault(); runCliCommand(cliCmd) }
                    else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
                        event.preventDefault()
                        historyIndex.current = Math.max(0, Math.min(cliHistory.current.length, historyIndex.current + (event.key === 'ArrowUp' ? -1 : 1)))
                        setCliCmd(cliHistory.current[historyIndex.current] ?? '')
                    }
                }} placeholder="theme <id> | sort <rec|new|reply> | /kw | #id | help" aria-label="终端命令行"/></div>
                : <><strong className="hole-cli-mode" data-mode={selected ? 'pager' : 'normal'}>{selected ? 'PAGER' : 'NORMAL'}</strong><code className="hole-cli-path">{cliPath}</code>
                    <output>{cliFeedback || (searchQuery ? 'grep: ' + searchQuery : !selected && !tagQuery ? feed.items.length + ' records' : '')}</output>
                    <span className="hole-cli-keys" aria-hidden="true">j/k · / · : · q · r</span>
                    <button type="button" aria-label="打开终端命令行" className="hole-cli-cmd-trigger" onClick={() => { setCliPromptOpen(true); setCliCmd(''); requestAnimationFrame(() => cliInput.current?.focus()) }}>:</button></>}
        </footer>}
        {zoomNotice !== null && <div className="hole-zoom-notice" role="status">{formatText(Math.round(zoomNotice * 100) + '%')}</div>}
        <ImageLightbox image={lightbox} close={closeLightbox}/>
    </div></ImageViewerContext.Provider></TreeholeThemeContext.Provider>
}
