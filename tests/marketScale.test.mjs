import assert from 'node:assert/strict'
import { test } from 'node:test'
import { observeMarketScale } from '../src/features/market/marketScale.ts'

test('시장과 명예의 전당은 창과 배율이 바뀌어도 16:9 무대 전체를 표시한다', t => {
  const original = globalThis.ResizeObserver
  let resize, stopped = false
  globalThis.ResizeObserver = class {
    constructor(callback) { resize = callback }
    observe(node) { assert.equal(node, stage) }
    disconnect() { stopped = true }
  }
  t.after(() => {
    if (original) globalThis.ResizeObserver = original
    else Reflect.deleteProperty(globalThis, 'ResizeObserver')
  })
  const rect = {width:1280,height:720}
  let scale
  const stage = {getBoundingClientRect:() => rect}
  const panel = {style:{setProperty(key, value) {
    assert.equal(key, '--market-scale')
    scale = Number(value)
  }}}
  const stop = observeMarketScale(stage, panel)
  assert.equal(scale, 1)
  for (const [width,height] of [[1536,754],[1440,790],[1024,520],[3440,930],[800,920],[892.5,476.25]]) {
    Object.assign(rect, {width,height})
    resize()
    assert(1280 * scale <= width + .01 && 720 * scale <= height + .01)
    assert(Math.abs(1280 * scale - width) < .01 || Math.abs(720 * scale - height) < .01)
  }
  stop()
  assert(stopped)
})
