import {useEffect, useMemo, useState, useSyncExternalStore, type CSSProperties} from 'react'
import type {TreeholeBuffer} from './treehole-buffer'
import {countPostTags, topTags, type FeedCursor, type ForumPreferences, type TagSample} from './treehole-recommendations'
import {Icon} from '@host/renderer/src/Icon'
import {useTreeholeTheme} from './treehole-themes'

export function TreeholeMonitor({buffer, recommended, profile, cursor, seen, onClose}: {
    buffer: TreeholeBuffer; recommended: boolean; profile: ForumPreferences; cursor: FeedCursor | null; seen: ReadonlySet<number>; onClose: () => void
}) {
    const {formatText} = useTreeholeTheme()
    const monitor = useSyncExternalStore(buffer.subscribe, buffer.snapshot)
    const {status, error, inference, candidates, batches} = monitor
    const [forecast, setForecast] = useState(false)
    const [upcoming, setUpcoming] = useState<TagSample | null>(null)
    useEffect(() => {
        if (!recommended || !forecast || !cursor) { setUpcoming(null); return }
        const controller = new AbortController()
        void buffer.preview(cursor, profile, seen, controller.signal).then(posts => {
            if (!controller.signal.aborted) setUpcoming(countPostTags(posts))
        }).catch(() => { if (!controller.signal.aborted) setUpcoming(null) })
        return () => controller.abort()
    }, [buffer, recommended, forecast, cursor, profile, seen, monitor])
    const sample = useMemo(() => topTags(forecast ? (cursor && upcoming ? [upcoming] : []) : batches.map(b => b.tags)),
        [forecast, cursor, upcoming, batches])
    const last = batches.at(-1)
    const state = !profile.tags.length ? '未选兴趣' : {idle: '等待候选', scoring: '评分中', ready: '评分完成', error: '评分失败'}[status]
    return <section className="hole-monitor" aria-label={formatText('推荐仪表盘')}>
        <header><h2><Icon name="dashboard"/>{formatText('推荐仪表盘')}</h2>
            <button type="button" className="icon-button" title={formatText('关闭')} aria-label={formatText('关闭仪表盘')} onClick={onClose}><Icon name="close"/></button>
        </header>
        {!recommended ? <p>{formatText('当前未开启推荐')}</p> : <>
            <div className="hole-monitor-group">
                <h3>{formatText('主题分布')}</h3>
                <div className="hole-tag-window" role="group" aria-label={formatText('主题统计范围')}>
                    <button aria-pressed={forecast} onClick={() => setForecast(true)}>{formatText('下批预估')}</button>
                    <button aria-pressed={!forecast} onClick={() => setForecast(false)}>{formatText('近期推荐')}</button>
                </div>
                <p className="hole-tag-sample">{formatText(forecast ? '下批候选' : '近 ' + batches.length + ' 批')} · {formatText(sample.total + ' 篇')} · {formatText('未识别主题 ' + sample.untagged + ' 篇')}</p>
                {sample.rows.length ? <ol className="hole-tag-ranking" aria-label={formatText('主题推荐频率')}>
                    {sample.rows.map(([tag, count]) => {
                        const percent = count / sample.total * 100
                        const displayTag = formatText(tag)
                        return <li key={tag}>
                            <span className="hole-rank-tag" title={displayTag}>{displayTag}</span>
                            <span>{formatText(count + ' 篇 · ' + (+percent.toFixed(1)) + '%')}</span>
                            <span className="hole-frequency-track" aria-hidden="true"><i style={{'--coverage': percent + '%'} as CSSProperties}/></span>
                        </li>
                    })}
                </ol> : <p>{formatText(sample.total ? '本组尚未识别出具体主题' : forecast ? '暂无已就绪的候选帖' : '暂无推荐记录')}</p>}
            </div>
            <div className="hole-monitor-group">
                <h3>{formatText('点击偏好')}</h3>
                <dl>
                    <dt>{formatText('近期 · 50%')}</dt><dd>{formatText(buffer.history.recent.length + ' / 15 次')}</dd>
                    <dt>{formatText('历史 · 50%')}</dt><dd>{formatText(buffer.history.older ? buffer.history.older + ' 次' : '均匀分配')}</dd>
                </dl>
                <h3>{formatText('本地语义模型')} <span data-state={status}>{formatText(state)}</span></h3>
                {status === 'error' && <p role="alert" style={{overflowWrap: 'anywhere'}}>{formatText(error ?? '')}</p>}
                <dl>
                    <dt>{formatText('送评候选')}</dt><dd>{formatText(String(candidates))}</dd>
                    <dt>{formatText('已评分帖子')}</dt><dd>{formatText(inference ? String(inference.scored) : '—')}</dd>
                    <dt title={formatText('本批唯一正文中，已有本地向量的数量')}>{formatText('正文缓存命中')}</dt><dd>{formatText(inference ? inference.hits + ' / ' + inference.bodies : '—')}</dd>
                    <dt>{formatText('新增正文推理')}</dt><dd>{formatText(inference ? String(inference.runs) : '—')}</dd>
                    <dt>{formatText('评分往返')}</dt><dd>{formatText(inference ? inference.ms + ' ms' : '—')}</dd>
                </dl>
            </div>
            <div className="hole-monitor-group">
                <h3>{formatText('最近一次推荐')}</h3>
                <dl>
                    <dt>{formatText('排序候选')}</dt><dd>{formatText(last ? String(last.candidates) : '—')}</dd>
                    <dt>{formatText('送出帖子')}</dt><dd>{formatText(last ? String(last.delivered) : '—')}</dd>
                    <dt>{formatText('搜索送出')}</dt><dd>{formatText(last ? String(last.fromSearch) : '—')}</dd>
                    <dt>{formatText('话题换位')}</dt><dd>{formatText(last ? String(last.diversified) : '—')}</dd>
                    <dt>{formatText('取帖与排序')}</dt><dd>{formatText(last ? last.elapsedMs + ' ms' : '—')}</dd>
                </dl>
                <h3>{formatText('语义覆盖率')}</h3>
                {batches.length ? <>
                    <div className="hole-coverage" role="img" aria-label={formatText('由旧到新，各批已评分数与送出数：' + batches.map(b => b.scored + '/' + b.delivered).join('，'))}>
                        {batches.map((batch, i) => <div key={i} title={formatText('已评分 ' + batch.scored + ' / 送出 ' + batch.delivered)}>
                            <i style={{height: (batch.delivered ? batch.scored / batch.delivered * 100 : 0) + '%'}}/>
                        </div>)}
                    </div>
                    <div className="hole-chart-axis"><span>{formatText('近 ' + batches.length + ' 批')}</span><span>{formatText('本批 ' + last!.scored + '/' + last!.delivered)}</span></div>
                </> : <p>{formatText('等待首批推荐')}</p>}
            </div>
        </>}
    </section>
}
