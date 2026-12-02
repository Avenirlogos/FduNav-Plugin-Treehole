const localCodes = new Set([
    '1f389', '1f44a', '1f44b', '1f44c', '1f44d', '1f44e', '1f44f', '1f47b', '1f480',
    '1f494', '1f4a1', '1f4a5', '1f4a9', '1f4aa', '1f4af', '1f525', '1f600', '1f601',
    '1f602', '1f603', '1f604', '1f605', '1f606', '1f609', '1f60a', '1f60d', '1f60e',
    '1f60f', '1f610', '1f611', '1f612', '1f613', '1f614', '1f615', '1f616', '1f617',
    '1f618', '1f619', '1f61a', '1f61b', '1f61c', '1f61d', '1f61e', '1f61f', '1f620',
    '1f621', '1f622', '1f623', '1f624', '1f625', '1f626', '1f627', '1f628', '1f629',
    '1f62a', '1f62b', '1f62c', '1f62d', '1f62e', '1f62f', '1f630', '1f631', '1f632',
    '1f633', '1f634', '1f635', '1f636', '1f637', '1f641', '1f642', '1f643', '1f644',
    '1f648', '1f649', '1f64a', '1f64f', '1f914', '1f92f', '1f970', '1f973', '1f974',
    '1f975', '1f976', '1f977', '1f978', '2b50'
])

const aliases: Record<string, string> = {
    smile: '1f604', happy: '1f600', grin: '1f601', joy: '1f602', laugh: '1f606',
    wink: '1f609', blush: '1f60a', heart_eyes: '1f60d', heart: '1f494', broken_heart: '1f494',
    kissing_heart: '1f618', thinking: '1f914', sob: '1f62d', cry: '1f622', angry: '1f620',
    rage: '1f621', confused: '1f615', worried: '1f61f', neutral_face: '1f610',
    expressionless: '1f611', unamused: '1f612', sweat: '1f613', pensive: '1f614',
    disappointed: '1f61e', scream: '1f631', dizzy_face: '1f635', mask: '1f637',
    upside_down: '1f643', rolling_eyes: '1f644', monkey: '1f648', see_no_evil: '1f648',
    hear_no_evil: '1f649', speak_no_evil: '1f64a', pray: '1f64f', thumbsup: '1f44d',
    '+1': '1f44d', thumbsdown: '1f44e', '-1': '1f44e', clap: '1f44f', wave: '1f44b',
    ok_hand: '1f44c', punch: '1f44a', muscle: '1f4aa', tada: '1f389', fire: '1f525',
    poop: '1f4a9', shit: '1f4a9', dash: '1f4a8', bulb: '1f4a1', star: '2b50', ghost: '1f47b',
    skull: '1f480', sobbing: '1f62d', heart_decoration: '1f494'
}

const emojiKeys = [...localCodes]
    .map(code => String.fromCodePoint(...code.split('-').map(value => parseInt(value, 16))))
    .concat(Object.keys(aliases).map(alias => ':' + alias + ':'))
    .sort((a, b) => b.length - a.length)

function codeFor(value: string) {
    const code = [...value.trim()].map(character => character.codePointAt(0)!.toString(16)).join('-')
    return localCodes.has(code) ? code : null
}

export function localEmojiSource(value: string) {
    const input = value.trim()
    if (!input) return null
    const alias = input.replace(/^:|:$/g, '').toLowerCase()
    const code = aliases[alias] ?? codeFor(input)
    return code ? './treehole-emojis/' + code + '.svg' : null
}

export function splitLocalEmojis(value: string): Array<{text?: string; source?: string}> {
    const parts: Array<{text?: string; source?: string}> = []
    let cursor = 0
    let textStart = 0
    const pushText = (text: string) => { if (text) parts.push({text}) }
    while (cursor < value.length) {
        const rest = value.slice(cursor)
        const match = emojiKeys.find(key => rest.startsWith(key))
        if (match) {
            pushText(value.slice(textStart, cursor))
            parts.push({source: localEmojiSource(match)!})
            cursor += match.length
            textStart = cursor
            continue
        }
        cursor++
    }
    pushText(value.slice(textStart))
    return parts
}

export function localEmojiFromImage(alt: string, source: string) {
    const candidates = [alt, source.split('/').pop()?.split('?')[0]?.replace(/\.[a-z0-9]+$/i, '') ?? '']
    for (const candidate of candidates) {
        const local = localEmojiSource(candidate)
        if (local) return local
        const code = candidate.toLowerCase().replace(/_/g, '-')
        if (localCodes.has(code)) return './treehole-emojis/' + code + '.svg'
    }
    return null
}
