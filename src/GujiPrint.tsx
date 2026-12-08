import {useMemo, type CSSProperties} from 'react'
export const gujiFace = 'STXingkai, "华文行楷", "華文行楷", "Xingkai SC", KaiTi, cursive'

const marks: Record<string, string> = {
    '，': ',', '。': '。', '、': '、', '；': ';', '：': ':', '！': '!', '？': '?', '…': '⋮',
    '《': '︽', '》': '︾', '〈': '︿', '〉': '﹀', '「': '﹁', '」': '﹂', '『': '﹃', '』': '﹄',
    '（': '︵', '）': '︶', '【': '︻', '】': '︼', '〔': '︹', '〕': '︺', '—': '│', '·': '·',
    '［': '﹇', '］': '﹈', '｛': '︷', '｝': '︸', '〖': '︗', '〗': '︘', '．': '.', '‧': '·',
    ',': ',', '.': '.', ';': ';', ':': ':', '!': '!', '?': '?', '(': '︵', ')': '︶',
}
const ink = new Map<string, string>()
let measure: CanvasRenderingContext2D | null
function inkMask(glyph: string) {
    let mask = ink.get(glyph)
    if (!mask) {
        measure ??= document.createElement('canvas').getContext('2d')
        if (!measure) return
        measure.canvas.width = measure.canvas.height = 100
        measure.canvas.lang = 'zh-HK'
        measure.font = '600 100px ' + gujiFace
        const m = measure.measureText(glyph)
        measure.fillText(glyph, 50 + (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2,
            50 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2)
        mask = 'url("' + measure.canvas.toDataURL() + '")'
        ink.set(glyph, mask)
    }
    return mask
}

// Centre the ink, not the font's full-width advance (many Xingkai marks sit in a corner).
export function GujiProse({text}: {text: string}) {
    return useMemo(() => text.split(/(https?:\/\/[^\s<>"']+|[\w]+(?:[.:/@'’-][\w]+)+|\p{P})/gu).map((part, i) => {
        if (!Object.hasOwn(marks, part)) return part
        const glyph = marks[part]
        const mask = inkMask(glyph)
        return mask ? <i key={i} className="hole-guji-mark" data-glyph={glyph} style={{'--mark':mask} as CSSProperties}>{part}</i> : part
    }), [text])
}

interface SealGlyph {
    char: string
    x: number
    y: number
    size: number
    sx?: number
    sy?: number
}

function layoutSealGlyphs(chars: string[]): SealGlyph[] {
    if (chars.length === 1) {
        return [{char: chars[0], x: 22, y: 22.5, size: 24}]
    }
    if (chars.length === 2) {
        return [
            {char: chars[0], x: 29.2, y: 22.3, size: 15.6, sx: 0.92, sy: 1.14},
            {char: chars[1], x: 14.8, y: 22.3, size: 15.6, sx: 0.92, sy: 1.14},
        ]
    }
    if (chars.length === 3) {
        return [
            {char: chars[0], x: 29.2, y: 15.2, size: 12.6, sx: 0.94, sy: 1.06},
            {char: chars[1], x: 29.2, y: 29.3, size: 12.6, sx: 0.94, sy: 1.06},
            {char: chars[2], x: 14.8, y: 22.3, size: 15.6, sx: 0.9, sy: 1.14},
        ]
    }
    const rows = Math.ceil(chars.length / Math.max(1, Math.floor(Math.sqrt(chars.length))))
    const cols = Math.ceil(chars.length / rows)
    const span = 29
    const cellW = span / cols
    const cellH = span / rows
    const size = Math.min(cellW, cellH) * 0.92
    return chars.map((char, index) => {
        const col = cols - 1 - Math.floor(index / rows)
        const row = index % rows
        return {
            char,
            x: 7.5 + (col + 0.5) * cellW,
            y: 7.5 + (row + 0.5) * cellH,
            size,
        }
    })
}

const stoneRimPath = 'M3.6 3.2 14.5 2.7 15.8 3.5 17 2.8 29.5 2.7 31 3.4 32.4 2.8 40.5 3.4 41.2 12.2 40.4 13.6 41.3 15 41.2 28.5 40.5 29.8 41.2 31.2 40.6 40.7 28 41.2 26.8 40.4 25.4 41.2 12.5 41.1 11.2 40.5 9.8 41.2 3.3 40.6 2.8 27.5 3.6 26.2 2.8 24.8 2.9 12.8 3.5 11.5 2.9 10.2Z'

export function GujiSeal({label, owner = false}: {label: string; owner?: boolean}) {
    const latin = /^[\x20-\x7e]+$/.test(label)
    const chars = Array.from(label)
    const n = Math.ceil(Math.sqrt(chars.length))
    const lines = Array.from({length: Math.ceil(chars.length / n)}, (_, i) => chars.slice(i * n, (i + 1) * n).join(''))
    const glyphs = latin ? [] : layoutSealGlyphs(chars)
    const angle = owner ? 1.15 : -1.25
    return <span className={owner ? 'hole-owner-seal' : 'hole-name-seal'} title={label} aria-label={label}>
        <svg viewBox="0 0 44 44" aria-hidden="true">
            <g transform={`rotate(${angle} 22 22)`}>
                <path className="hole-seal-rim" d={stoneRimPath}/>
                {!owner && <rect className="hole-seal-inner" x="5.4" y="5.4" width="33.2" height="33.2" rx="1"/>}
                {latin ? lines.map((line, i) => <text key={i} className="hole-seal-glyph" x="22" y={8.5 + (i + 0.5) * 27 / lines.length}
                    dominantBaseline="central" fontSize={Math.min(13.5, 25 / Math.max(lines.length, line.length * 0.52))}>{line}</text>)
                    : glyphs.map((glyph, i) => {
                        const scaleTransform = glyph.sx && glyph.sy
                            ? `translate(${glyph.x} ${glyph.y}) scale(${glyph.sx} ${glyph.sy}) translate(${-glyph.x} ${-glyph.y})`
                            : undefined
                        return <text key={i} className="hole-seal-glyph" x={glyph.x} y={glyph.y}
                            dominantBaseline="central" fontSize={glyph.size} transform={scaleTransform}>{glyph.char}</text>
                    })}
                <circle className="hole-seal-speck" cx="9.2" cy="7.1" r="0.65"/>
                <circle className="hole-seal-speck" cx="36.4" cy="11.8" r="0.55"/>
                <circle className="hole-seal-speck" cx="12.4" cy="36.8" r="0.7"/>
                <circle className="hole-seal-speck" cx="34.2" cy="35.6" r="0.55"/>
            </g>
        </svg>
    </span>
}
