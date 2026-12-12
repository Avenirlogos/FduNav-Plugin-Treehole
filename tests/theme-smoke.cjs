// Run with the host's Electron executable after building the plugin.
const {app, protocol, BrowserWindow, session} = require('electron')
const assert = require('node:assert/strict')
const {readFile, writeFile} = require('node:fs/promises')
const path = require('node:path')
const dist = path.resolve(__dirname, '../dist')
const id = 'com.github.avenirlogos.treehole'
const scheme = 'fdunav-plugin'
const origin = scheme + '://' + id
const csp = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'"
app.setPath('userData', path.resolve(__dirname, '../node_modules/.cache/theme-smoke'))
protocol.registerSchemesAsPrivileged([{scheme, privileges: {standard: true, secure: true, supportFetchAPI: true}}])

// Only account/storage and forum responses are fixtures. The iframe runs dist and the real SDK.
function host(id, origin, saved) {
    const ok = data => ({ok: true, data})
    const date = '2026-11-01T12:00:00Z'
    const url = 'https://forum.fduhole.com/'
    const publicUrl = 'https://image.fduhole.com/images/'
    const image = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="48" height="32"><rect width="48" height="32" fill="teal"/></svg>')
    const canvas = document.createElement('canvas')
    canvas.width = 48; canvas.height = 32
    canvas.getContext('2d').fillRect(0, 0, 48, 32)
    const jpeg = canvas.toDataURL('image/jpeg').split(',')[1]
    const html = '<picture><source srcset="' + publicUrl + 'photo.md.png?size=2 2x"><img alt="备选图" src="' + url + 'missing.jpg"></picture>'
    const text = [
        '《图书馆》22:30 熄灯吗？',
        '上课的笔记放在这里，欢迎补充。今天整理了线性代数与微观经济学的高频考点，尤其需要注意期中之后的推导题与历年真题里的常见陷阱。',
        '今天在光华楼看到了久违的晴天，风吹过草坪的时候整个人都静下来了。其实大学四年里有很多不起眼的傍晚，后来回想起来却比任何宏大的时刻都更闪亮。祝大家期末周一切顺利，按时吃饭、早点休息，别被焦虑推着跑。'
    ]
    const floor = (i, text) => ({id: i + 100, number: i, author: [0, 3].includes(i) ? '青竹' : '橘子', created: date, text, quote: null})
    const views = [68, 59, 56, 51, 49, 44, 41, 38]
    const items = Array.from({length: 8}, (_, i) => ({id: 800 - i, tags: ['校园'], views: views[i], replies: 2,
        created: date, first: floor(0, i === 0 ? html + ' ![重试图](' + url + 'retry(1).png) :smile: :dx_roll: ' + text[2] : text[i % 3]),
        last: floor(1, i === 4 ? text[2].repeat(6) : '谢谢分享。')}))
    items[4].first.text = text[2].repeat(8)
    const floors = items.map((_, i) => floor(i, i === 2 ? text.join('').repeat(24) : i === 1 ? html : text[i % 3]))
    floors[5].quote = {author: '青竹', text: '“这里”是哪裏？'}
    const key = 'fdunav:treehole:theme:v1:viewer'
    const storage = {[key]: saved}
    let attempts = 0
    const channel = new MessageChannel()
    channel.port1.onmessage = async ({data}) => {
        if (data.type !== 'request') return
        let result
        const [name, args] = data.args
        if (data.method === 'storage') {
            if (name === 'set') storage[args.key] = args.value
            result = name === 'keys' ? Object.keys(storage) : name === 'get' ? storage[args] ?? null : null
        } else if (name === 'accounts.getState') result = ok({status: 'signed-in', username: 'viewer'})
        else if (name === 'accounts.getTheme') result = ok('light')
        else if (name === 'net.fetch' && !args.auth) {
            if (args.url === publicUrl + 'photo.md.png?size=2') result = {ok: true, body: 'data:image/png;base64,AAAA'}
            if (args.url === publicUrl + 'photo.png?size=2' && args.responseType === 'base64')
                result = {ok: true, status: 200, headers: {'content-type': 'text/plain; charset=utf-8'}, body: jpeg}
        } else if (name === 'net.fetch' && args.auth === 'campus-forum' && args.responseType === 'json') {
            const post = items.find(post => args.url === url + 'api/holes/' + post.id)
            if (post) result = {ok: true, status: 200, body: {id: post.id, view: post.views, reply: post.replies}}
        } else if (name === 'research.image') {
            result = args[0] === url + 'retry(1).png' && ++attempts > 1
                ? ok(image) : {ok: false, error: 'fixture: image unavailable'}
        } else if (name === 'research.posts' && window.tagPaging) {
            const dates = Array.from({length:5}, (_,i) => new Date(Date.UTC(2026,9,28-i)).toISOString())
            const n = dates.indexOf(args[0])
            result = args[0] === null ? ok({items, next:dates[0]}) : n === 4
                ? ok({items:[{...items[0], id:60, created:dates[4], first:floor(0,'旧卷正文'), last:null}], next:null})
                : ok({items:[],next:dates[n+1]})
        } else if (name === 'research.posts' && window.freshPost) {
            window.freshReads++
            result = ok({items: [{...items[1], id: 801, created: new Date().toISOString(), first: floor(0, '刷新测试')}, ...items], next: null})
        } else if (name === 'research.posts') result = ok({items, next: null})
        else if (name === 'research.searchCandidates') result = ok({items: items.map(post => ({...post, last: null, views: 0, replies: 0})), next: null})
        else if (name === 'research.floors') {
            await window.floorGate
            result = ok({items: args[0] === 800 ? floors.map((floor,i) => i ? floor :
                {...floor,text:floor.text + '<img alt="同楼详情图" src="' + url + 'missing.jpg">'}) : floors, next: null})
        }
        channel.port1.postMessage({type: 'result', id: data.id, ok: result !== undefined, value: result ?? null})
    }
    document.querySelector('iframe').contentWindow.postMessage({type: 'fdunav:connect', apiVersion: 1,
        pluginId: id, surface: 'page', state: {}}, origin, [channel.port2])
}

async function main() {
    const ses = session.fromPartition('theme-smoke')
    const violations = []
    ses.webRequest.onBeforeRequest({urls: ['http://*/*', 'https://*/*']}, (req, done) => {
        violations.push(req.resourceType); done({cancel: true})
    })
    ses.protocol.handle(scheme, async req => {
        const url = new URL(req.url)
        if (url.hostname === 'test') return new Response('<style>*{margin:0}iframe{width:100vw;height:100vh;border:0;display:block}</style><iframe sandbox="allow-scripts allow-same-origin" src="' + origin + '/index.html"></iframe>', {headers: {'content-type': 'text/html'}})
        const file = path.resolve(dist, '.' + decodeURIComponent(url.pathname))
        if (url.hostname !== id || !file.startsWith(dist + path.sep)) return new Response(null, {status: 404})
        const mime = {'.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.svg': 'image/svg+xml'}[path.extname(file)]
        return new Response(await readFile(file), {headers: {'content-type': mime ?? 'application/octet-stream', 'content-security-policy': csp}})
    })
    const win = new BrowserWindow({show: false, useContentSize: true, width: 1040, height: 660,
        webPreferences: {session: ses, backgroundThrottling: false, offscreen: !!process.env.TREEHOLE_SCREENSHOTS}})
    await win.loadURL(scheme + '://test/')
    await win.webContents.executeJavaScript('(' + host + ')(' + [id, origin, process.argv[2] || 'unknown'].map(JSON.stringify).join(',') + ')')
    const frame = win.webContents.mainFrame.frames[0]
    const run = expression => frame.executeJavaScript(expression)
    const until = async expression => {
        for (let i = 0; i < 100; i++) {
            if (await run(expression)) return
            await new Promise(resolve => setTimeout(resolve, 30))
        }
        throw Error('Timed out: ' + expression + '\n' + await run('document.body.innerText.slice(0,800)'))
    }
    await run(`window.$ = s => document.querySelector(s); window.pane = () => $('.hole-pane:not([hidden])');
        window.card = () => pane().querySelector('.hole-card'); window.click = s => $(s).click();
        window.key = k => document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:k,bubbles:true,cancelable:true}));
        window.violations = []; document.addEventListener('securitypolicyviolation', e => violations.push(e.violatedDirective))`)
    await until("document.querySelector('.hole-preview')")
    assert.equal(await run("$('.treehole').dataset.holeTheme"), 'default')
    assert.equal(await run("card().querySelector('.hole-reply strong').textContent"), '橘子')
    const skin = async index => {
        await run("click('.hole-theme-control > button')")
        assert.equal(await run("document.querySelectorAll('.hole-theme-picker-item').length"), 4)
        await run("document.querySelectorAll('.hole-theme-picker-item')[" + index + "].click(); key('Escape')")
        await until("$('.treehole').dataset.holeTheme === '" + ['default', 'guji', 'broadsheet', 'terminal'][index] + "' && !$('.hole-theme-picker')")
    }
    const position = async () => {
        await until("pane().querySelectorAll('.hole-card').length >= 2")
        const result = await run(`(() => {
            const s = pane().querySelector('.hole-scroll'), [a,b] = pane().querySelectorAll('.hole-card');
            s.scrollLeft = 0; const x = a.getBoundingClientRect().left, next = b.getBoundingClientRect().left;
            a.dispatchEvent(new WheelEvent('wheel', {deltaY:160,bubbles:true,cancelable:true}));
            return [x, next, s.scrollLeft, a.getBoundingClientRect().left - x];
        })()`)
        assert.ok(result[0] > result[1] && result[2] < 0 && result[3] > 0, JSON.stringify(result))
        await run("pane().querySelector('.hole-scroll').scrollLeft = 0")
        return result
    }
    const screenshot = async name => {
        await run("new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 120))))")
        if (process.env.TREEHOLE_SCREENSHOTS) {
            await writeFile(path.join(process.env.TREEHOLE_SCREENSHOTS, name + '.png'), (await win.webContents.capturePage()).toPNG())
        }
    }
    await skin(1)
    const vertical = selector => run("getComputedStyle($(" + JSON.stringify(selector) + ")).writingMode")
    for (const selector of ['.hole-feed-head','.hole-section-select','.hole-search-form input','.hole-modes button'])
        assert.equal(await vertical(selector),'vertical-rl')
    console.log('guji feed [firstX,nextX,scrollLeft,contentDeltaX]', await position())
    const gujiCheck = await run(`(() => {
        const cards = [...pane().querySelectorAll('.hole-card')];
        const widths = cards.map(c => Math.round(c.getBoundingClientRect().width));
        const text = [...pane().querySelectorAll('.hole-meta, .hole-guji-step')].map(e=>e.textContent).join('');
        const digits = text.match(/[0-9]/g) || [];
        const font = getComputedStyle(card().querySelector('.hole-text')).fontFamily;
        return {widths, uniqueWidths: new Set(widths).size, digits, font, sample: cards[0].innerText.replace(/\\s+/g, ' ').slice(0, 80)};
    })()`)
    console.log('guji check', gujiCheck)
    assert.deepEqual(gujiCheck.digits, [], 'metadata should use financial numerals')
    assert.ok(await run("pane().innerText.includes('22:30')"))
    assert.ok(await run("!$('.hole-guji-paper-toggle')"))
    assert.ok(gujiCheck.uniqueWidths >= 2, 'guji cards should vary in width by content: ' + JSON.stringify(gujiCheck.widths))
    assert.match(gujiCheck.font, /^"?STXingkai/i)
    assert.ok(await run("parseFloat(getComputedStyle(card().querySelector('.hole-text')).fontSize) >= 23"))
    assert.equal(await run("pane().querySelector('.hole-preview > .hole-guji-step')"), null)
    assert.ok(await run("pane().querySelector('.hole-guji-mark[data-glyph=︽]')?.textContent === '《'"))
    assert.equal(await run("$('.treehole').lang"), 'zh-HK')
    assert.equal(await run("pane().innerText.includes('橘子')"), false)
    assert.equal(await run("card().querySelector('.hole-reply b').textContent"), '壹階和')
    const checkSeals = async () => assert.deepEqual(await run(`(() => {
        const bad = [];
        for (const card of pane().querySelectorAll('.hole-card')) {
            const group = card.lastElementChild;
            const rect = group.getBoundingClientRect(), box = card.getBoundingClientRect();
            const meta = group.previousElementSibling.getBoundingClientRect();
            const seals = [...group.children].map(s=>s.getBoundingClientRect());
            if (seals.some(s => Math.abs(s.width-s.height)>1) || (seals[1] &&
                (Math.abs(seals[0].left-seals[1].left)>1 || seals[1].top<seals[0].bottom))) bad.push('not a single column of square seals');
            if (!group.matches('.hole-signature') || rect.width <= 0 || rect.height <= 0 ||
                rect.left < box.left || rect.left - box.left > 20 || rect.bottom > box.bottom ||
                box.bottom - rect.bottom > 20 || rect.right > meta.left + 1) bad.push(group.textContent);
        }
        return bad;
    })()`), [], 'each signature should have space at the lower left')
    await checkSeals()
    const intactColumns = async () => assert.deepEqual(await run(`(() => {
        const invalid = [];
        for (const el of pane().querySelectorAll('.hole-preview .hole-text, .hole-preview .hole-reply > span:last-child')) {
            const box = el.getBoundingClientRect();
            const range = document.createRange(); range.selectNodeContents(el);
            const card = el.closest('.hole-card').getBoundingClientRect();
            if ([...range.getClientRects()].some(r => r.width && (r.left < box.left-1 || r.right > box.right+1 || r.left < card.left || r.right > card.right || r.bottom > card.bottom))) invalid.push(el.className);
        }
        return invalid;
    })()`), [])
    await intactColumns()
    assert.match(await run("card().querySelector('time').textContent"), /年..月..日 .時.刻$/)
    await until("$('.hole-image-error') && $('img[alt=备选图]')?.naturalWidth > 0")
    assert.ok(await run("$('img[alt=备选图]').src.startsWith('data:image/jpeg;base64,')"))
    await run("click('.hole-image-error')")
    await until("['重试图','表情','dx_roll'].every(alt => document.querySelector('img[alt=' + alt + ']')?.naturalWidth > 0)")
    await screenshot('guji-feed')
    await run("click('.hole-theme-control > button')")
    await until("$('.hole-theme-picker')")
    await screenshot('guji-picker')
    assert.ok(await run(`(() => {
        const button = $('.hole-theme-control > button').getBoundingClientRect(), menu = $('.hole-theme-picker').getBoundingClientRect()
        return menu.right <= button.left && button.left - menu.right < 16 && button.top < menu.bottom && button.bottom > menu.top
    })()`))
    await run("key('Escape')")
    await until("!$('.hole-theme-picker')")
    assert.equal(await run("!!pane().querySelector('.hole-feed-head')"), true)
    for (const index of [0, 2, 3]) {
        await skin(index)
        const theme = await run("$('.treehole').dataset.holeTheme")
        win.setContentSize(390, 720)
        await until("innerWidth === 390")
        await screenshot(theme + '-narrow')
        assert.ok(await run("[pane(), pane().querySelector('.hole-head'), pane().querySelector('.hole-scroll')].every(e=>e.scrollWidth<=e.clientWidth+1)"), theme + ' narrow viewport overflow')
        win.setContentSize(1040, 660)
        await until("innerWidth === 1040")
        if (index !== 2) await screenshot(theme + '-feed')
        if (index === 0) {
            await run("card().click()")
            await until("pane().querySelector('img[alt=同楼详情图]')?.naturalWidth === 48")
            await run("pane().querySelector('.hole-back').click()")
        }
        if (index === 2) {
            const newsCheck = await run(`(() => {
                const lead = pane().querySelector('.hole-card[data-news-tier="lead"]');
                const brief = pane().querySelector('.hole-card[data-news-tier="brief"]');
                const figure = pane().querySelector('.hole-news-figure');
                const caption = pane().querySelector('figcaption, .hole-news-caption');
                const tiers = [...pane().querySelectorAll('.hole-card')].map(c => c.dataset.newsTier);
                return {leadW: lead?.getBoundingClientRect().width || 0, briefW: brief?.getBoundingClientRect().width || 0, alt: figure?.querySelector('img')?.alt, caption: !!caption, tiers};
            })()`)
            console.log('broadsheet check', newsCheck)
            assert.equal(newsCheck.alt, '备选图')
            assert.equal(newsCheck.caption, false)
            assert.equal(await run("!!pane().querySelector('.hole-news-kicker')"), false)
            const sizes = await run("[...pane().querySelectorAll('.hole-preview')].map(c => [Number(c.querySelector('.hole-counts > span').textContent),parseFloat(getComputedStyle(c.querySelector('.hole-text')).fontSize)]).sort((a,b)=>a[0]-b[0])")
            const fontFor = views => sizes.find(([n]) => n === views)[1]
            assert.ok(fontFor(51) > fontFor(49) * 1.5, 'short posts should get larger type')
            assert.ok(fontFor(68) > fontFor(56), 'heat matters for equal copy length')
            assert.ok(newsCheck.leadW > newsCheck.briefW * 1.5, 'lead story should span wider than brief: ' + JSON.stringify(newsCheck))
            assert.ok(await run(`(() => {
                const rects = [...pane().querySelectorAll('.hole-preview')].map(c => c.getBoundingClientRect());
                const left = Math.min(...rects.map(r=>r.left)), right = Math.max(...rects.map(r=>r.right));
                return rects.every(r => {
                    const row = rects.filter(s => Math.abs(s.top-r.top)<1).sort((a,b)=>a.left-b.left);
                    return Math.abs(row[0].left-left)<1 && Math.abs(row.at(-1).right-right)<1 &&
                        row.every((s,i)=>!i || Math.abs(s.left-row[i-1].right)<1);
                });
            })()`), 'every newspaper row should occupy the whole measure')
            const toggleFold = async () => {
                await until("pane().querySelector('.hole-news-expand')")
                await run("window.foldButton = pane().querySelector('.hole-news-expand'); window.frameBox = document.getElementById(foldButton.getAttribute('aria-controls'))")
                assert.ok(await run("frameBox.scrollHeight > frameBox.clientHeight && frameBox.clientHeight <= 336"))
                await run("foldButton.click()")
                await until("foldButton.getAttribute('aria-expanded') === 'true' && frameBox.clientHeight >= frameBox.scrollHeight-1")
                await run("foldButton.click()")
                await until("frameBox.clientHeight < frameBox.scrollHeight")
            }
            await toggleFold()
            await screenshot('broadsheet-feed')
            await run("card().click()")
            await until("pane().querySelector('[data-news-span=wide]')")
            assert.equal(await run("pane().querySelector('figcaption, .hole-news-caption')"), null)
            assert.ok(await run("pane().querySelector('[data-news-span=opening]').clientWidth > pane().querySelector('[data-news-span=short]:not(:has(.hole-news-gallery))').clientWidth * 1.5"))
            assert.ok(await run("pane().querySelector('[data-news-span=short]:has(.hole-news-gallery) img').naturalWidth > 0"))
            await toggleFold()
            await screenshot('broadsheet-thread')
            assert.ok(await run(`(() => {
                const img = pane().querySelector('[data-copy-size=photo] img')
                const r = img.getBoundingClientRect()
                return r.width >= 40 && r.height >= 24 && document.elementFromPoint(r.left+r.width/2,r.top+r.height/2) === img
            })()`), 'the image-only response must be visible and clickable')
            await run("pane().querySelector('.hole-back').click()")
        }
        await run("click('img[alt=重试图]')")
        await until("$('.hole-lightbox img')?.naturalWidth > 0")
        assert.equal(await run("getComputedStyle($('.hole-lightbox')).position"), 'fixed')
        await run("key('Escape')")
        await until("!$('.hole-lightbox')")
    }
    assert.ok(await run("[...pane().querySelectorAll('time')].every(t => t.textContent === String(Math.floor(Date.parse(t.dateTime)/1000)))"))
    assert.equal(await run("getComputedStyle(card().querySelector('.hole-tag-button')).color"), 'rgb(116, 203, 232)')
    assert.match(await run("getComputedStyle(card().querySelector('.hole-text')).fontFamily"), /^"?Cascadia Mono"?/)
    assert.equal(await run("card().querySelector('.hole-cli-record b').textContent"), '#800')
    assert.equal(await run("$('.hole-cli-mode').textContent"), 'NORMAL')
    await run("click('.hole-section-bar > button')")
    await until("$('.hole-shell-prompt')")
    await screenshot('terminal-mkdir')
    assert.equal(await run("$('.hole-section-form .primary-button').textContent"), '[enter]')
    await run("key('Escape')")
    await until("!$('.hole-section-form')")
    await run("key(':')")
    await until("$('.hole-cli-cmdline input')")
    await run(`(() => {
        const inp = $('.hole-cli-cmdline input');
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(inp, ':conf');
        inp.dispatchEvent(new Event('input', {bubbles: true}));
        inp.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true, cancelable: true}));
    })()`)
    await until("$('.hole-settings')")
    await screenshot('terminal-settings')
    await run("click('.hole-settings-head-actions button:first-child')")
    await until("$('.hole-monitor')")
    await screenshot('terminal-monitor')
    await run("click('.hole-monitor header button'); click('.hole-settings-button')")
    await until("$('.hole-settings')")
    await run("key('Escape')")
    await until("!$('.hole-settings')")
    await run("key('/')")
    await until("document.activeElement.matches('.hole-search-form input')")
    await run("key('Escape')")
    await until("!document.activeElement.matches('input')")
    await run("key('j'); key('Enter')")
    await until("pane().querySelector('.hole-floor-card .hole-cli-command')")
    assert.equal(await run("$('.hole-cli-mode').textContent"), 'PAGER')
    assert.ok(await run("pane().querySelector('.hole-cli-floor em').textContent === 'OP'"))
    await screenshot('terminal-thread')
    await run("key('j')")
    assert.ok(await run("pane().contains(document.activeElement) && document.activeElement.matches('.hole-floor-card')"))
    await run("key('q')")
    await until("pane().querySelector('.hole-feed-head')")
    await win.webContents.executeJavaScript("window.freshPost = true; window.freshReads = 0")
    await run("pane().querySelector('.hole-scroll').scrollTop = 300; key('r')")
    await until("pane().textContent.includes('#801') && pane().textContent.includes('#800')")
    assert.equal(await win.webContents.executeJavaScript('window.freshReads'), 1)
    assert.equal(await run("pane().querySelector('.hole-scroll').scrollTop"), 0)
    await run("click('.hole-modes button:nth-child(2)')")
    await until("card()?.querySelector('.hole-cli-record b').textContent === '#801'")
    await run("click('.hole-modes button:first-child')")
    await until("card() && !$('.hole-feed-head > button:last-child').disabled")
    await win.webContents.executeJavaScript("window.freshPost = false")
    await skin(1)
    await win.webContents.executeJavaScript("window.tagPaging = true")
    await run("$('.hole-feed-head > button:last-child').click()")
    await until("card() && !$('.hole-feed-head > button:last-child').disabled")
    await run("card().querySelector('.hole-tag-button').click()")
    console.log('guji tag', await position())
    await run("pane().querySelector('.hole-scroll').scrollLeft = -100000")
    await until("pane().querySelector('.hole-status button')")
    await run("pane().querySelector('.hole-status button').click()")
    await until("[...pane().querySelectorAll('.hole-preview')].some(c=>c.textContent.includes('舊卷正文'))")
    await run("window.tagScroll = pane().querySelector('.hole-scroll'); tagScroll.scrollLeft = -100000; window.tagX = tagScroll.scrollLeft")
    await win.webContents.executeJavaScript("void (window.floorGate = new Promise(resolve => window.releaseFloors = resolve))")
    await run("[...pane().querySelectorAll('.hole-preview')].find(c=>c.textContent.includes('舊卷正文')).click()")
    await until("pane().querySelector('.hole-loading')")
    assert.deepEqual(await run("(() => {const s=pane().querySelector('.hole-loading'), css=getComputedStyle(s); return [s.textContent,css.writingMode,parseFloat(css.fontSize)>=26]})()"), ['展卷中','vertical-rl',true])
    await win.webContents.executeJavaScript("window.releaseFloors()")
    console.log('guji thread', await position())
    await checkSeals()
    await run("window.floorAt = i => pane().querySelectorAll('.hole-floor-card')[i]")
    const marks = () => run("[0,3,5].map(i=>[floorAt(i).querySelector('.hole-guji-step').textContent, [...floorAt(i).lastElementChild.children].map(s=>s.textContent)])")
    assert.deepEqual(await marks(), [['唱',['青竹','洞主']],['參階唱',['青竹','洞主']],['伍階和',['橘子']]])
    assert.equal(await run("floorAt(5).querySelector('blockquote').lastElementChild.textContent"), '青竹洞主')
    await screenshot('guji-thread')
    const long = await run("(() => {const p=pane().querySelectorAll('.hole-floor-card')[2].querySelector('p');return [p.clientWidth,p.scrollWidth,p.clientHeight,p.scrollHeight]})()")
    assert.ok(long[0] >= long[1]-1 && long[2] >= long[3]-1, 'long floor clipped: ' + long)
    await run("pane().querySelector('.hole-back').click()")
    await until("pane().querySelector('.hole-tag-results-head')")
    assert.ok(await run("tagScroll === pane().querySelector('.hole-scroll') && Math.abs(tagScroll.scrollLeft-tagX)<2 && pane().innerText.includes('舊卷正文')"))
    await run("pane().querySelector('.hole-back').click()")
    await run(`const inp = $('.hole-search-form input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(inp,'校园'); inp.dispatchEvent(new Event('input',{bubbles:true}));`)
    await run("click('.hole-search-submit')")
    await until("pane().querySelector('.hole-search-results-head')")
    console.log('guji search', await position())
    assert.deepEqual(await run("[...card().querySelectorAll('.hole-counts > span')].map(s=>s.textContent)"), ['陸拾捌','貳'])
    win.setContentSize(390, 680)
    await until("innerWidth <= 400")
    console.log('guji narrow', await position())
    await intactColumns()
    await checkSeals()
    await run("pane().querySelector('.hole-back').click()")
    await run("click('.hole-feed-head .hole-settings-button')")
    await until("document.querySelectorAll('.hole-theme-card').length === 4")
    assert.equal(await vertical('.hole-settings .hole-theme-card'),'vertical-rl')
    assert.ok(await run("[...document.querySelectorAll('.hole-theme-card')].every(b=>b.textContent===b.querySelector('strong').textContent)"))
    await screenshot('guji-settings-narrow')
    assert.ok(await run("$('.hole-settings').scrollWidth <= $('.hole-settings').clientWidth + 1"), 'narrow settings should fit without horizontal scrolling')
    await run("Array.from($('.hole-settings').querySelectorAll('label')).find(l => l.textContent.includes('Gary')).querySelector('input').click(); $('.hole-settings button[aria-label=關閉設置]').click()")
    await until("!$('.hole-settings')")
    await run("card().click()")
    await until("floorAt(5)")
    assert.deepEqual(await marks(), [['唱',['Gary','洞主']],['參階唱',['Gary','洞主']],['伍階和',['Gary']]])
    await screenshot('guji-english-seal')
    await checkSeals()
    assert.deepEqual(await run("window.violations"), [])
    assert.deepEqual(violations, [])
    console.log('PASS: four skins, fallback, images and retry, lightbox, RTL, long floor, CLI keys/font, both pickers, CSP')
}
const deadline = setTimeout(() => app.exit(1), 30000)
app.whenReady().then(main).then(() => {clearTimeout(deadline); app.exit(0)}, e => {console.error(e); app.exit(1)})
