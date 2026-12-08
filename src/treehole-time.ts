const stems = '甲乙丙丁戊己庚辛壬癸'
const branches = '子丑寅卯辰巳午未申酉戌亥'
const mod = (value: number, base: number) => ((value % base) + base) % base
const cycle = (value: number) => stems[mod(value, 10)] + branches[mod(value, 12)]
const dayMs = 86400000

// Apparent solar longitude (Meeus, low precision); each 30 degrees from Lichun starts a month.
function solarMonth(ms: number) {
    const t = (ms / dayMs + 2440587.5 - 2451545) / 36525
    const sin = (degrees: number) => Math.sin(degrees * Math.PI / 180)
    const mean = 280.46646 + t * (36000.76983 + 0.0003032 * t)
    const anomaly = 357.52911 + t * (35999.05029 - 0.0001537 * t)
    const longitude = mean + (1.914602 - 0.004817 * t) * sin(anomaly)
        + (0.019993 - 0.000101 * t) * sin(2 * anomaly) + 0.000289 * sin(3 * anomaly)
        - 0.00569 - 0.00478 * sin(125.04 - 1934.136 * t)
    return Math.floor(mod(longitude - 315, 360) / 30)
}

export function gujiTime(ms: number): string {
    const local = new Date(ms + 8 * 3600000)
    const month = solarMonth(ms)
    const year = local.getUTCFullYear() - (local.getUTCMonth() <= 1 && month >= 10 ? 1 : 0)
    const yearIndex = year - 4
    const monthStem = mod(yearIndex * 2 + 2 + month, 10)
    // 2000-01-07 was a Jiazi day. Use the Shanghai civil day, including at 23:00.
    const day = Math.floor((local.getTime() - Date.UTC(2000, 0, 7)) / dayMs)
    const minute = (local.getUTCHours() * 60 + local.getUTCMinutes() + 60) % 1440
    const hour = branches[Math.floor(minute / 120)]
    const quarter = '初一二三四五六七'[Math.floor(minute % 120 / 15)]
    return cycle(yearIndex) + '年' + stems[monthStem] + branches[(month + 2) % 12] + '月' + cycle(day) + '日 ' + hour + '時' + quarter + '刻'
}
