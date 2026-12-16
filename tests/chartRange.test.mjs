import assert from 'node:assert/strict'
import { test } from 'node:test'
import { panRange, visibleRange, zoomRange } from '../src/features/market/chartRange.ts'

test('단기와 장기 구간은 공개된 마지막 주까지만 따라간다', () => {
  for (const weeks of [13,26,52,156,260,'all']) {
    for (const total of [0,1,13,52,70,520]) {
      const count = weeks === 'all' ? total : Math.min(total, weeks)
      assert.deepEqual(visibleRange(total, {weeks}), {start:total-count, count})
    }
  }
})

test('포인터를 기준으로 확대하고 양 끝에서 과거 이동을 제한한다', () => {
  const zoomed = zoomRange(520, {weeks:'all'}, 0.5, true)
  assert.deepEqual(zoomed, {weeks:416,start:52})
  assert.deepEqual(zoomRange(520, zoomed, 0.5, false), {weeks:'all'})
  assert.deepEqual(zoomRange(520, {weeks:13}, 0, true), {weeks:13})
  assert.deepEqual(panRange(520,52,-1), {weeks:52,start:0})
  assert.deepEqual(panRange(520,52,500), {weeks:52})
  assert.deepEqual(visibleRange(125,panRange(120,52,10)), {start:10,count:52})
})
