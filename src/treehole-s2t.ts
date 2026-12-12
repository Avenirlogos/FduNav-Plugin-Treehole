// The phrase pass runs before the character map so that ambiguous words keep
// their historical meaning in the guji skin.
const phrases: ReadonlyArray<readonly [string, string]> = [
    ['最新发布', '最新刊載'], ['跳转到底部', '捲至卷末'], ['返回列表', '歸卷'], ['取消全选', '罷選'],
    ['推荐仪表盘', '舉薦觀象臺'], ['只看DZ', '唯覽洞主'], ['屏蔽帖子', '掩藏此卷'], ['正在加载', '展卷中'],
    ['加载失败', '展卷未果'], ['最新回复', '最新回覆'], ['最新帖', '最新帖'], ['多选', '擇多'], ['全选', '盡選'],
    ['复制', '錄存'], ['已屏蔽', '已掩藏'], ['刚刚', '方才'], ['分钟前', '刻前'], ['小时前', '時前'],
    ['头发', '頭髮'], ['发现', '發現'], ['里面', '裏面'], ['后面', '後面'], ['回复', '回覆'], ['复杂', '複雜'],
    ['该楼层已删除', '此階已刪除'], ['暂无可显示的楼层', '暫無可閱之階'], ['暂无楼主发言', '暫無唱辭'],
    ['复习', '複習'], ['干嘛', '幹嘛'], ['干净', '乾淨'], ['钟头', '鐘頭'], ['复旦', '復旦'], ['树洞', '樹洞'],
    ['推荐', '推薦'], ['设置', '設置'], ['登录', '登入'], ['搜索', '搜尋'], ['标签', '標籤'], ['帖子', '帖子'], ['Top 10', '前拾'],
    ['专区', '專區'], ['添加', '新增'], ['删除', '刪除'], ['喜欢', '喜歡'], ['不感兴趣', '不感興趣'], ['屏蔽', '屏蔽'],
    ['取消', '取消'], ['保存', '儲存'], ['刷新', '重新整理'], ['查看', '查看'], ['浏览', '瀏覽'], ['回复数', '回覆數'],
    ['浏览数', '瀏覽數'], ['暂无', '暫無'], ['没有', '沒有'], ['找到', '找到'], ['错误', '錯誤'], ['重试', '重試'],
    ['输入', '輸入'], ['创建', '建立'], ['关闭', '關閉'], ['打开', '開啟'], ['当前', '目前'], ['偏好', '偏好'],
    ['兴趣', '興趣'], ['内容', '內容'], ['时间', '時間'], ['作者', '作者'], ['主题', '主題'], ['统计', '統計'],
    ['范围', '範圍'], ['近期', '近期'], ['历史', '歷史'], ['候选', '候選'], ['评分', '評分'], ['完成', '完成'],
    ['失败', '失敗'], ['最近', '最近'], ['一次', '一次'], ['排序', '排序'], ['送出', '送出'], ['覆盖率', '覆蓋率'],
    ['等待', '等待'], ['本批', '本批'], ['均匀', '均勻'], ['分配', '分配'], ['树洞设置', '樹洞設置'],
    ['多栏', '多欄'], ['单栏', '單欄'], ['桌面', '桌面'], ['主题皮肤', '卷軸形制'], ['界面皮肤', '卷軸形制'],
    ['默认素净', '素淨本色'], ['跟随宿主', '隨同宿主'], ['线装古籍', '線裝古籍'], ['宣纸竖排', '宣紙直書'],
    ['旦园晨报', '旦園晨報'], ['复古铅印报刊', '鉛印報刊'], ['日月光华', '日月光華'], ['极客终端', '極客終端'],
]

// High-frequency simplified/traditional pairs kept inline with strict 1:1 alignment.
const simplified = '万与丑专业东丝丢两严丧个丰临为丽举义乌乐乔习乡书买乱乳乾了予争事二于云互五井亚些亡交产亩亲亵人亿仅从仓仪们价众优伙会伪伤伦伫体余佣佥佬佰佛作你佣侣侥侦侧侨侩俭债倾储儿党兰关兴养兽内冈册写军农冯冲决况冻净凉减几凤凶击划刘则刚创删别剂剑剥剧剩劝办务劢动勋势勾匀区医华协卑单卖卢卫却卵卷厂厅历厉压厌厕厢县参双发变叙只台叶号司合后向吓吕吗听吴员呜咏呐呛咱咸响哑哗哟唤啰啸团园图国圆圣场坏块坚坛坝坞坟垄垒垦垫复夏夕梦够夸夹夺奋奖妆妇妈妩妪姗娱娄娅娇娱婴孙学宁宝实宠审宪宫家宽宾寝对寻导寿将尔尘尝尝层属岁岂岗岛岭岳峡币师帅带帮庆庄庐库应庙废开异弃张弥归当录彝彻忆忏忧快怀态总恒恳恶恼悦悯惊惧惨惯惧愿戏战户扑扎找护报担拟拣择挂挚挠挡挣挤挥损捡换据掷掸掺抢护报拟摆摇摊撑撵敌数斋断无旧时显昼晕暂术朴机杀杂权条来杨杯极构枢枪柜柔柯树样桥机梦欢歼殴殿毁毅毙气氢汇汉污汤沈沟没沧泪洁浅浆浇测济浑浓涛涡涝涧涨淀渊渍温湾湿溃滞滚满滤滥滨滩灭灯灵灾炉点炼烟烦烧热焕营击狱献玑环现珑琼电畅画疗疯癞监盖盗盘眨着矫矿码祸禄禅离种积称稳穷窃竖竞笔笋筑筛签简算管粮粜类粹精糟紧红纤约级纪纳纵纷纸纹纽线组终经绑结绝统继绩绪续绔绣绳维绵绷绿缀缆网罗罚置羁翘翩肃肾胜脉脑脚脱脸腊腾臓舆艺节芍芜芦苍苏苹茎药莲获莹营萧萨蓝蔼虑虚虫虾蚀蚁虽衅补表袄装褐褴襟见观规视览觉订计认讥讨让训议讯记讲许论设访证评词译试诗诚话诞诡询该详诫诬语误诱说请诸读课谁调谈谊谋谎谢谣谨识谱贝贞负贡财责贤败账货质贩贯贮贵贷费贸贺贼资赔赐赏赘赡赵赶趋跃车轧轨轻载较辈轮软轰轴转轿输辖辞辩边辽达迁过迈运近还这进远违连迟适选逊透递逻郁郊邮邻郑酝醇释里重野量金鉴针钉钩铁铅铃铜铸银铺链销锁锅锈锋错锤锦锯长门闪闭问闲闯闷闻阀阅队阳阴阵阶际陆陈险随隐隶难雾霉静面革韦韩页顶顺须顷顿颁领颇预频颗题颜风飞饭饮馆饰饱驳马驭驯驰驱驶驻驾骑骗骚鱼鲁鲜鸟鸡鸣鸦麦黄齐齿龙龟国么为这栏宽齐体标头览卷显颜换滚轮键盘留楼'.replace(/\s+/g, '')
const traditional = '萬與醜專業東絲丟兩嚴喪個豐臨為麗舉義烏樂喬習鄉書買亂乳乾了予爭事二於雲互五井亞些亡交產畝親褻人億僅從倉儀們價眾優伙會偽傷倫佇體餘佣僉佬佰佛作你佣侶僥偵側僑儈儉債傾儲兒黨蘭關興養獸內岡冊寫軍農馮沖決況凍淨涼減幾鳳兇擊劃劉則剛創刪別劑劍剝劇剩勸辦務勣動勳勢勾勻區醫華協卑單賣盧衛卻卵卷廠廳歷厲壓厭廁廂縣參雙發變敘只臺葉號司合後向嚇呂嗎聽吳員嗚詠吶嗆咱咸響啞嘩喲喚囉嘯團園圖國圓聖場壞塊堅壇壩塢墳壟壘墾墊復夏夕夢夠誇夾奪奮獎妝婦媽嫵嫗姍娛婁婭嬌娛嬰孫學寧寶實寵審憲宮家寬賓寢對尋導壽將爾塵嘗嘗層屬歲豈崗島嶺嶽峽幣師帥帶幫慶莊廬庫應廟廢開異棄張彌歸當錄彝徹憶懺憂快懷態總恆懇惡惱悅憫驚懼慘慣懼願戲戰戶撲紮找護報擔擬揀擇掛摯撓擋掙擠揮損撿換據擲撣摻搶護報擬擺搖攤撐攆敵數齋斷無舊時顯晝暈暫術樸機殺雜權條來楊杯極構樞槍櫃柔柯樹樣橋機夢歡殲毆殿毀毅斃氣氫匯漢污湯沈溝沒滄淚潔淺漿澆測濟渾濃濤渦澇澗漲澱淵漬溫灣濕潰滯滾滿濾濫濱灘滅燈靈災爐點煉煙煩燒熱煥營擊獄獻璣環現瓏瓊電暢畫療瘋癩監蓋盜盤眨著矯礦碼禍祿禪離種積稱穩窮竊豎競筆筍築篩簽簡算管糧糶類粹精糟緊紅纖約級紀納縱紛紙紋紐線組終經綁結絕統繼績緒續絝繡繩維綿繃綠綴纜網羅罰置羈翹翩肅腎勝脈腦腳脫臉臘騰臟輿藝節芍蕪蘆蒼蘇蘋莖藥蓮獲瑩營蕭薩藍藹慮虛蟲蝦蝕蟻雖釁補表襖裝褐襤襟見觀規視覽覺訂計認譏討讓訓議訊記講許論設訪證評詞譯試詩誠話誕詭詢該詳誡誣語誤誘說請諸讀課誰調談誼謀謊謝謠謹識譜貝貞負貢財責賢敗賬貨質販貫貯貴貸費貿賀賊資賠賜賞贅贍趙趕趨躍車軋軌輕載較輩輪軟轟軸轉轎輸轄辭辯邊遼達遷過邁運近還這進遠違連遲適選遜透遞邏鬱郊郵鄰鄭醞醇釋裡重野量金鑑針釘鉤鐵鉛鈴銅鑄銀鋪鏈銷鎖鍋鏽鋒錯錘錦鋸長門閃閉問閒闖悶聞閥閱隊陽陰陣階際陸陳險隨隱隸難霧黴靜面革韋韓頁頂順須頃頓頒領頗預頻顆題顏風飛飯飲館飾飽駁馬馭馴馳驅駛駐駕騎騙騷魚魯鮮鳥雞鳴鴉麥黃齊齒龍龜國麼為這欄寬齊體標頭覽卷顯顏換滾輪鍵盤留樓'.replace(/\s+/g, '')

const characterMap = new Map<string, string>()
for (let index = 0; index < Math.min(simplified.length, traditional.length); index += 1) {
    const from = [...simplified][index]
    const to = [...traditional][index]
    if (from && to && from !== to) characterMap.set(from, to)
}

const upperDigits = ['零', '壹', '貳', '參', '肆', '伍', '陸', '柒', '捌', '玖'] as const
const smallUnits = ['', '拾', '佰', '仟'] as const
const bigUnits = ['', '萬', '億', '兆'] as const

export function digitsToUpper(digits: string): string {
    return digits.replace(/\d/g, d => upperDigits[Number(d)] ?? d)
}

export function intToUpper(value: number | string): string {
    const clean = String(value).replace(/^0+(?=\d)/, '')
    if (!/^\d+$/.test(clean)) return digitsToUpper(String(value))
    if (clean === '0') return upperDigits[0]
    if (clean.length > 16) return digitsToUpper(clean)
    const groups: string[] = []
    for (let end = clean.length; end > 0; end -= 4) {
        groups.unshift(clean.slice(Math.max(0, end - 4), end))
    }
    let out = ''
    let needZero = false
    for (let g = 0; g < groups.length; g += 1) {
        const group = groups[g]
        const bigIndex = groups.length - 1 - g
        let chunk = ''
        let zeroPending = out.length > 0 && group.startsWith('0')
        for (let i = 0; i < group.length; i += 1) {
            const digit = Number(group[i])
            const unitIndex = group.length - 1 - i
            if (digit === 0) {
                if (chunk || (out && !needZero)) zeroPending = true
            } else {
                if (zeroPending || needZero) {
                    chunk += upperDigits[0]
                    zeroPending = false
                    needZero = false
                }
                const omitLeadingOne = digit === 1 && unitIndex === 1 && !out && !chunk
                chunk += (omitLeadingOne ? '' : upperDigits[digit]) + smallUnits[unitIndex]
            }
        }
        if (chunk) {
            out += chunk + (bigUnits[bigIndex] ?? '')
            needZero = false
        } else if (out) {
            needZero = true
        }
    }
    return out || upperDigits[0]
}

export function gujiFloorLabel(number: number, owner: boolean): string {
    return number === 0 ? '唱' : intToUpper(number) + '階' + (owner ? '唱' : '和')
}

function encodeTokenIndex(index: number): string {
    let n = index
    let label = ''
    do {
        label = String.fromCharCode(65 + (n % 26)) + label
        n = Math.floor(n / 26)
    } while (n > 0)
    return label
}

function twoDigitMinute(value: string): string {
    const n = Number(value)
    if (value.length === 2 && value.startsWith('0') && n > 0) return upperDigits[0] + upperDigits[n]
    return intToUpper(n)
}

function numberToUpper(raw: string): string {
    if (raw.includes('.')) {
        const [intPart, fracPart] = raw.split('.')
        const prefix = intPart.length > 8 || (intPart.length > 1 && intPart.startsWith('0'))
            ? digitsToUpper(intPart) : intToUpper(intPart)
        return prefix + '點' + digitsToUpper(fracPart)
    }
    if (raw.length > 8 || (raw.length > 1 && raw.startsWith('0'))) return digitsToUpper(raw)
    return intToUpper(raw)
}

function replaceArabicNumbers(text: string): string {
    let out = text
    // Multi-part dotted versions (e.g. 1.0.6) -> 壹・零・陸
    out = out.replace(/\b\d+(?:\.\d+){2,}\b/g, match => match.split('.').map(digitsToUpper).join('・'))
    // Dates (e.g. 2026/11/1 or 2026-11-01) -> 貳零貳陸年拾壹月壹日
    out = out.replace(/\b(\d{4})[/-](\d{1,2})[/-](\d{1,2})\b/g, (_, y, m, d) =>
        `${digitsToUpper(y)}年${intToUpper(Number(m))}月${intToUpper(Number(d))}日`)
    // Year prefix (e.g. 2026年) -> 貳零貳陸年
    out = out.replace(/(\d{4})年/g, (_, y) => `${digitsToUpper(y)}年`)
    // Times (e.g. 12:30 or 09:05:01) -> 拾貳時參拾分
    out = out.replace(/\b(\d{1,2}):(\d{2})(?::(\d{2}))?\b/g, (_, h, m, s) =>
        `${intToUpper(Number(h))}時${twoDigitMinute(m)}分` + (s ? `${twoDigitMinute(s)}秒` : ''))
    // Inline floor references carry no author identity.
    out = out.replace(/\b(\d+)[Ff]\b/g, (_, n) => Number(n) === 0 ? '唱' : intToUpper(n) + '階')
    // Reply-floor / post references (##123, #794)
    out = out.replace(/##(\d+)/g, (_, n) => `第${intToUpper(Number(n))}則`)
    out = out.replace(/#(\d+)/g, (_, n) => `第${intToUpper(Number(n))}卷`)
    // Percentages (e.g. 50% or 12.5%) -> 百分之伍拾
    out = out.replace(/(\d+(?:\.\d+)?)\s*%/g, (_, num) => `百分之${numberToUpper(num)}`)
    // Remaining numbers (decimals or integers)
    out = out.replace(/\d+(?:\.\d+)?/g, match => numberToUpper(match))
    return digitsToUpper(out)
}

export function toTraditional(input: string): string {
    let result = input
    for (const [from, to] of phrases) result = result.split(from).join(to)
    return [...result].map(character => characterMap.get(character) ?? character).join('')
}

function hkPunctuation(text: string): string {
    if (!/\p{Script=Han}/u.test(text)) return text
    const marks: Record<string, string> = {',': '，', ':': '：', ';': '；', '!': '！', '?': '？'}
    return text
        .replace(/“/g, '「').replace(/”/g, '」')
        .replace(/‘([^‘]*?)’(?![a-z])/gi, '『$1』')
        .replace(/(?<=[\p{Script=Han}」』》])[,;:!?]/gu, mark => marks[mark])
        .replace(/(?<=[\p{Script=Han}」』》])(?:\.{3}|…{1,2})(?![.…])/gu, '……')
        .replace(/(?<=[\p{Script=Han}」』》])\.(?=\s|$|[\p{Script=Han}」』])/gu, '。')
}

export function toGujiText(input: string, keepNumbers = false): string {
    if (!input) return input
    const urls: string[] = []
    const tokenMap = new Map<string, string>()
    const masked = input.replace(/https?:\/\/[^\s<>"')\]}]+/gi, url => {
        const key = encodeTokenIndex(urls.length)
        const token = `\uE000URL${key}\uE001`
        urls.push(url)
        tokenMap.set(key, url)
        return token
    })
    const traditionalText = toTraditional(masked).replace(/裡/g, '裏')
    const converted = hkPunctuation(keepNumbers ? traditionalText : replaceArabicNumbers(traditionalText))
    if (!urls.length) return converted
    return converted.replace(/\uE000URL([A-Z]+)\uE001/g, (_, key) => tokenMap.get(key) ?? '')
}

export const s2tAlignment = {simplified, traditional}
