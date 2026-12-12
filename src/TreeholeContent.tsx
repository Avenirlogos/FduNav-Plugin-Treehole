import {createContext, useContext, useEffect, useMemo, useState} from 'react'
import {localEmojiFromImage, splitLocalEmojis} from './treehole-emojis'
import {localStickerFromImage, splitLocalStickers} from './treehole-stickers'
import {useTreeholeTheme} from './treehole-themes'
import {toGujiText} from './treehole-s2t'
import {GujiProse} from './GujiPrint'
import {api, imageCache} from './treehole-session'

type RichPart = {kind: 'text'; value: string} | {kind: 'image'; src: string; alternatives?: string[]; alt: string; variant: 'emoji' | 'sticker' | 'image'}
export const ImageViewerContext = createContext<(source: string, alt: string) => void>(() => {})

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

export function richParts(text: string) {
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
    if (cached) {
        imageCache.delete(source)
        imageCache.set(source, cached)
        return cached
    }
    const loading = api().image(source).then(result => {
        if (!result.ok) throw new Error(result.error)
        return result.data
    })
    loading.catch(() => { if (imageCache.get(source) === loading) imageCache.delete(source) })
    imageCache.set(source, loading)
    if (imageCache.size > 64) imageCache.delete(imageCache.keys().next().value!)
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
        event.stopPropagation()
        for (const src of [source, ...alternatives ?? []]) imageCache.delete(src)
        setError(''); setResolved(''); setAttempt(value => value + 1)
    }}>{formatText(error.includes('图片类型无法识别') ? '宿主未识别图片格式，点击重试' : alt + '加载失败，点击重试')}</button>
    if (!src) return <span className="hole-image-placeholder" role="status" aria-label={formatText('正在加载图片')}/>
    const className = 'hole-inline-image hole-image-trigger' + (variant === 'image' ? '' : ' hole-local-' + variant)
    return <img key={attempt} className={className} src={src} alt={alt} decoding="async"
        onClick={event => { event.stopPropagation(); openImage(src, alt) }} onError={() => setError('无法解码图片。')}/>
}

export function RichText({text, editorial = false, preview}: {text: string; editorial?: boolean; preview?: string}) {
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
    const renderParts = (parts: RichPart[]) => parts.map((part, index) => part.kind === 'image'
        ? <TreeholeImage key={JSON.stringify([index, part.src, part.alternatives])} source={part.src} alternatives={part.alternatives} alt={part.alt} variant={part.variant}/>
        : <span key={index}>{theme === 'guji' ? <GujiProse text={toGujiText(part.value, true)}/> : formatText(part.value)}</span>)
    if (theme === 'broadsheet' && editorial) {
        const photos: Array<Extract<RichPart, {kind: 'image'}>> = []
        const inlineParts: RichPart[] = []
        for (const part of parts) {
            if (part.kind === 'image' && part.variant === 'image') photos.push(part)
            else inlineParts.push(part)
        }
        const plainLength = inlineParts.reduce((n, part) => n + (part.kind === 'text' ? part.value.trim().length : 2), 0)
        const copySize = !plainLength ? 'photo' : plainLength < 28 ? 'short' : plainLength < 60 ? 'medium' : plainLength > 150 ? 'long' : 'normal'
        if (!photos.length) return <span className="hole-rich-text" data-copy-size={copySize}>{renderParts(parts)}</span>
        return <span className="hole-rich-text hole-rich-editorial" data-has-copy={plainLength > 0} data-copy-size={copySize}>
            <span className="hole-news-gallery">
                {photos.map((photo, index) => <span key={JSON.stringify([index, photo.src, photo.alternatives])} className="hole-news-figure">
                    <TreeholeImage source={photo.src} alternatives={photo.alternatives} alt={photo.alt} variant="image"/>
                </span>)}
            </span>
            {renderParts(inlineParts)}
        </span>
    }
    return <span className="hole-rich-text">{renderParts(parts)}</span>
}

export function ImageLightbox({image, close}: {image: {source: string; alt: string} | null; close: () => void}) {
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
