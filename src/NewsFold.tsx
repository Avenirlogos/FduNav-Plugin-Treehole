import {useId, useLayoutEffect, useRef, useState, type ReactNode} from 'react'
import {Icon} from '@host/renderer/src/Icon'

export function NewsFold({children}: {children: ReactNode}) {
    const [expanded, expand] = useState(false)
    const [clipped, clip] = useState(false)
    const id = useId()
    const outer = useRef<HTMLDivElement>(null)
    const inner = useRef<HTMLDivElement>(null)
    useLayoutEffect(() => {
        const frame = outer.current!, content = inner.current!
        if (expanded) return
        const check = () => clip(content.offsetHeight > frame.clientHeight + 1)
        const observer = new ResizeObserver(check)
        observer.observe(frame); observer.observe(content)
        check()
        return () => observer.disconnect()
    }, [expanded])
    return <div className="hole-news-fold">
        <div ref={outer} id={id} className="hole-news-viewport" data-open={expanded}><div ref={inner} className="hole-news-copy">{children}</div></div>
        {(expanded || clipped) && <button type="button" className="hole-news-expand" aria-expanded={expanded} aria-controls={id}
            onClick={e => { e.stopPropagation(); expand(!expanded) }}><Icon name="chevron"/>{expanded ? '收起' : '展开全文'}</button>}
    </div>
}
