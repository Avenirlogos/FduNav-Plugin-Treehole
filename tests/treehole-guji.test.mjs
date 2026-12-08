import assert from 'node:assert/strict'
import test from 'node:test'
import {gujiFloorLabel, s2tAlignment, toGujiText} from '../src/treehole-s2t.ts'

test('the opening floor and the two voices keep the original ranking', () => {
    assert.equal(gujiFloorLabel(0, false), '唱')
    assert.equal(gujiFloorLabel(3, true), '參階唱')
    assert.equal(gujiFloorLabel(5, false), '伍階和')
    assert.equal(gujiFloorLabel(105, false), '壹佰零伍階和')
    assert.equal(toGujiText('见5F'), '見伍階')
})

test('Hong Kong vertical prose uses corner quotes and full-width Chinese punctuation', () => {
    assert.equal(toGujiText('他说:“里面有‘书’吗?”'), '他說：「裏面有『書』嗎？」')
    assert.equal(toGujiText('听说...'), '聽說……')
    assert.equal(toGujiText('“don’t” 和 https://example.com/a?x=2&y=1'), '「don’t」 和 https://example.com/a?x=2&y=1')
    assert.equal(toGujiText('don’t change ASCII: hello!'), 'don’t change ASCII: hello!')
})

test('guji character tables stay aligned and the core phrases remain readable', () => {
    assert.equal([...s2tAlignment.simplified].length, [...s2tAlignment.traditional].length)
    assert.deepEqual(['树洞','回复','头发','发现','复旦','设置','跳转到底部'].map(toGujiText),
        ['樹洞','回覆','頭髮','發現','復旦','設置','捲至卷末'])
})
