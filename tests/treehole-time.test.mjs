import assert from 'node:assert/strict'
import test from 'node:test'
import {gujiTime} from '../src/treehole-time.ts'

test('Shanghai civil day, eight quarters per double-hour, no seconds', () => {
    const fmt = time => gujiTime(Date.parse('2024-02-10T' + time + '+08:00'))
    assert.equal(fmt('02:15:00'), '甲辰年丙寅月甲辰日 丑時五刻')
    assert.equal(fmt('02:29:59'), fmt('02:15:00'))
    assert.equal(fmt('23:00:00'), '甲辰年丙寅月甲辰日 子時初刻')
    assert.equal(gujiTime(Date.parse('2024-02-10T16:00:00Z')), '甲辰年丙寅月乙巳日 子時四刻')
})
test('year and month change at Lichun, not January 1 or lunar New Year', () => {
    assert.match(gujiTime(Date.parse('2024-02-03T12:00:00+08:00')), /^癸卯年乙丑月/)
    assert.match(gujiTime(Date.parse('2024-02-05T12:00:00+08:00')), /^甲辰年丙寅月/)
    assert.match(gujiTime(Date.parse('2024-03-06T12:00:00+08:00')), /^甲辰年丁卯月/)
})
