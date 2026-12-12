import {storage as localStorage} from './shared/storage'
import {useEffect, useRef, useState} from 'react'
import {treeholeSections, isCustomSection, normalizeSectionName, type SectionChoice, type TreeholeSection} from './shared/treehole-sections'
import {Icon} from '@host/renderer/src/Icon'
import {useTreeholeTheme} from './treehole-themes'

const builtins = Object.keys(treeholeSections) as TreeholeSection[]
const defaultFduNav = 'custom:FduNav' as const
const defaultSections: SectionChoice[] = [...builtins, defaultFduNav]

function sectionLabel(choice: SectionChoice) {
    if (choice.startsWith('custom:')) return choice.slice('custom:'.length)
    return treeholeSections[choice as TreeholeSection].name
}

function sameSection(a: SectionChoice, b: SectionChoice) {
    return normalizeSectionName(sectionLabel(a)) === normalizeSectionName(sectionLabel(b))
}

function parseSection(value: string): SectionChoice {
    if (builtins.includes(value as TreeholeSection)) return value as TreeholeSection
    return value.startsWith('custom:') ? value as `custom:${string}` : `custom:${value}`
}

function readSections(json: string | null, addDefaultFduNav = false) {
    if (!json) return defaultSections
    try {
        const saved = JSON.parse(json)
        if (!Array.isArray(saved)) return defaultSections
        const values = saved.filter((value): value is string => typeof value === 'string' && Boolean(value.trim()))
        if (!values.length) return defaultSections
        // Legacy storage may contain only custom names, so restore the built-in sections.
        const isCurrentFormat = values.some(value => value.startsWith('custom:') || builtins.includes(value as TreeholeSection))
        const choices: SectionChoice[] = isCurrentFormat
            ? values.map(parseSection)
            : [...defaultSections, ...values.map(value => `custom:${value}` as `custom:${string}`)]
        const defaults = addDefaultFduNav ? [...builtins, defaultFduNav] : builtins
        return [...defaults, ...choices].filter((choice, index, all) => all.findIndex(item => sameSection(item, choice)) === index)
    } catch { return defaultSections }
}

export function TreeholeSections({username, section, select}: {
    username: string; section?: SectionChoice; select: (section?: SectionChoice) => void
}) {
    const {formatText, theme} = useTreeholeTheme()
    const terminal = theme === 'terminal'
    const storageKey = 'fdunav:treehole:sections:v3:' + username
    const legacyStorageKey = 'fdunav:treehole:sections:v2:' + username
    const oldStorageKey = 'fdunav:treehole:sections:v1:' + username
    const [sections, setSections] = useState<SectionChoice[]>(() => {
        const current = localStorage.getItem(storageKey)
        const legacy = current ?? localStorage.getItem(legacyStorageKey) ?? localStorage.getItem(oldStorageKey)
        return readSections(legacy, !current)
    })
    const [editing, setEditing] = useState(false)
    const [draft, setDraft] = useState('')
    const [saveError, setSaveError] = useState(false)
    const [inputError, setInputError] = useState('')
    const nav = useRef<HTMLElement>(null)
    const plus = useRef<HTMLButtonElement>(null)
    const input = useRef<HTMLInputElement>(null)
    useEffect(() => {
        nav.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({block: 'nearest', inline: 'nearest'})
    }, [section])
    useEffect(() => {
        if (editing) requestAnimationFrame(() => input.current?.focus())
    }, [editing])
    function finish() {
        setDraft('')
        setInputError('')
        setEditing(false)
        plus.current?.focus()
    }
    function persist(next: SectionChoice[]) {
        setSections(next)
        try { localStorage.setItem(storageKey, JSON.stringify(next)); setSaveError(false) }
        catch { setSaveError(true) }
    }
    function add() {
        const name = draft.trim()
        const key = normalizeSectionName(name)
        if (!key) { setInputError('请输入专区名称。'); input.current?.focus(); return }
        if (key.length > 128) { setInputError('专区名称不能超过 128 个字符。'); input.current?.focus(); return }
        if (key === '全部') {
            select()
            finish()
            return
        }
        const builtin = builtins.find(id => normalizeSectionName(treeholeSections[id].name) === key || normalizeSectionName(id) === key)
        const choice = builtin ?? (`custom:${name}` as const)
        const existing = sections.find(item => sameSection(item, choice))
        if (!existing) persist([...sections, choice])
        setInputError('')
        select(existing ?? choice)
        finish()
    }
    function remove(choice: SectionChoice) {
        persist(sections.filter(item => !sameSection(item, choice)))
        if (section && sameSection(section, choice)) select()
    }
    return <>
        <div className="hole-section-bar">
            <nav ref={nav} className="hole-sections" aria-label={formatText('树洞专区')}>
                <button type="button" aria-pressed={!section} onClick={() => select()}>{formatText('全部')}</button>
                {sections.map(choice => <span className={'hole-section-tab' + (section === choice ? ' is-active' : '')} key={choice}>
                    <button type="button" className="hole-section-select" title={formatText(sectionLabel(choice))} aria-pressed={section === choice}
                        onClick={() => select(choice)}>{formatText(sectionLabel(choice))}</button>
                    {isCustomSection(choice) && <button className="hole-section-remove icon-button" title={formatText('删除' + sectionLabel(choice))} aria-label={formatText('删除' + sectionLabel(choice))}
                        onClick={event => { event.stopPropagation(); remove(choice) }}><Icon name="close"/></button>}
                </span>)}
            </nav>
            <button type="button" ref={plus} className="icon-button" aria-label={formatText('添加专区')} title={formatText('添加专区')} aria-expanded={editing}
                onClick={() => { setEditing(value => !value); setDraft(''); setInputError('') }}><Icon name="plus"/></button>
        </div>
        {editing && <div className="hole-section-form"
            onKeyDown={e => {
                if (e.nativeEvent.isComposing) return
                if (e.key === 'Enter') { e.preventDefault(); add() }
                if (e.key === 'Escape') finish()
            }}>
                {terminal && <span className="hole-shell-prompt" aria-hidden="true">~ $ <b>mkdir</b></span>}
                <input ref={input} list="hole-section-options" aria-label={formatText('专区名称')} placeholder={terminal ? 'directory' : formatText('输入专区名称')} maxLength={128} value={draft} onChange={e => { setDraft(e.target.value); setInputError('') }}/>
            <datalist id="hole-section-options">{builtins.filter(id => !sections.includes(id)).map(id => <option key={id} value={treeholeSections[id].name}/>)}</datalist>
                <button type="button" className="primary-button" title={formatText('创建')} onClick={add}>{terminal ? '[enter]' : formatText('创建')}</button>
            <button type="button" className="icon-button" title={formatText('取消')} aria-label={formatText('取消创建')} onClick={finish}><Icon name="close"/></button>
            {inputError && <span className="hole-section-error" role="alert">{formatText(inputError)}</span>}
        </div>}
        {saveError && <p role="alert">{formatText('专区已创建，本次未能保存到本机。')}</p>}
    </>
}
