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

export function GujiSeal({label, owner = false}: {label: string; owner?: boolean}) {
    const latin = /^[\x20-\x7e]+$/.test(label)
    const chars = Array.from(label)
    const n = Math.ceil(Math.sqrt(chars.length))
    const lines = Array.from({length: Math.ceil(chars.length / n)}, (_, i) => chars.slice(i*n, (i+1)*n).join(''))
    return <span className={owner ? 'hole-owner-seal' : 'hole-name-seal'} title={label} aria-label={label}>
        <svg viewBox="0 0 40 40" aria-hidden="true">
            <path className="hole-seal-rim" d="M2 2.5 15 2 16 3 17 2 37.5 2.5 38 17 37 18 38 19 37.5 37.5 26 38 25 37 24 38 2.5 37.5 2 25 3 24 2 22Z"/>
            {latin ? lines.map((line, i) => <text key={i} x="20" y={6 + (i + .78) * 28 / lines.length}
                fontSize={Math.min(14, 29 / lines.length)} textLength={Math.min(28, line.length * 8)} lengthAdjust="spacingAndGlyphs">{line}</text>)
                : chars.map((char, i) => {
                    const rows = Math.ceil(chars.length / Math.max(1, Math.floor(Math.sqrt(chars.length))))
                    const cols = Math.ceil(chars.length / rows)
                    return <svg key={i} x={4 + (cols - 1 - Math.floor(i/rows))*32/cols} y={4 + (i%rows)*32/rows}
                        width={32/cols} height={32/rows} viewBox="0 0 100 100" preserveAspectRatio="none">
                        <text x="50" y="85" fontSize="97">{char}</text>
                    </svg>
                })}
        </svg>
    </span>
}
