const bundledStickers = import.meta.glob('../resources/treehole-stickers/*.webp', {
    eager: true,
    query: '?inline',
    import: 'default'
}) as Record<string, string>

const stickerMap = new Map<string, string>()

for (const [path, dataUrl] of Object.entries(bundledStickers)) {
    const stem = path.split('/').pop()?.replace(/\.webp$/i, '').toLowerCase()
    if (stem && dataUrl) stickerMap.set(stem, dataUrl)
}

function normalizeStickerId(raw: string): string | null {
    const trimmed = raw.trim()
    if (!trimmed) return null
    const unwrapped = trimmed.replace(/^[:[]+|[:\]]+$/g, '').trim().toLowerCase()
    return stickerMap.has(unwrapped) ? unwrapped : null
}

function stemFromSource(source: string): string {
    const clean = source.trim().split('#')[0].split('?')[0]
    const lastSegment = clean.split('/').pop() ?? ''
    try {
        return decodeURIComponent(lastSegment).replace(/\.(?:webp|png|jpe?g|gif|avif|svg)$/i, '')
    } catch {
        return lastSegment.replace(/\.(?:webp|png|jpe?g|gif|avif|svg)$/i, '')
    }
}

export function localStickerSource(value: string): string | null {
    const id = normalizeStickerId(value)
    return id ? stickerMap.get(id) ?? null : null
}

export function localStickerFromImage(alt: string, ...sources: string[]): { source: string; id: string } | null {
    const candidates = [alt, ...sources.map(stemFromSource)]
    for (const candidate of candidates) {
        const id = normalizeStickerId(candidate)
        if (id) {
            const source = stickerMap.get(id)
            if (source) return {source, id}
        }
    }
    return null
}

const stickerTokenPattern = /:(dx_[a-z0-9_]+):|\[(dx_[a-z0-9_]+)\]/gi

export function splitLocalStickers(value: string): Array<{ text?: string; source?: string; alt?: string }> {
    const parts: Array<{ text?: string; source?: string; alt?: string }> = []
    let cursor = 0
    for (const match of value.matchAll(stickerTokenPattern)) {
        const index = match.index ?? 0
        const rawId = (match[1] ?? match[2] ?? '').toLowerCase()
        const source = stickerMap.get(rawId)
        if (!source) continue
        if (index > cursor) parts.push({text: value.slice(cursor, index)})
        parts.push({source, alt: rawId})
        cursor = index + match[0].length
    }
    if (cursor < value.length) parts.push({text: value.slice(cursor)})
    return parts.length ? parts : value ? [{text: value}] : []
}
