import assert from 'node:assert/strict'
import { test } from 'node:test'
import { assetMilestone } from '../src/features/market/assetMilestone.ts'

test('첫 1억 도달만 축하하고 재돌파·재접속은 건너뛴다', t => {
  const saved = new Map()
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  })
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => saved.get(key),
    setItem: (key, value) => saved.set(key, value),
  } })
  const pending = assetMilestone()
  assert.equal(pending.reached('one', 99_999_999), false)
  assert.equal(pending.reached('one', 100_000_000), true)
  assert.equal(pending.reached('one', 110_000_000), false)
  assert.equal(saved.size, 0)
  const reconnected = assetMilestone()
  assert.equal(reconnected.reached('one', 100_000_000), true)
  reconnected.markShown()
  assert.equal(reconnected.reached('one', 91_000_000), false)
  assert.equal(reconnected.reached('one', 110_000_000), false)
  const multi = assetMilestone(0)
  assert.equal(multi.reached('room', 110_000_000), true)
  multi.markShown()
  assert.equal(assetMilestone(1).reached('room', 110_000_000), true)
  assert.equal(assetMilestone(0).reached('room', 110_000_000), false)
  assert.equal(assetMilestone().reached('one', 110_000_000), false)
  assert.equal(reconnected.reached('two', 100_000_001), true)
})
