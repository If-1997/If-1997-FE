import { test } from 'node:test'
import assert from 'node:assert/strict'
import { assetReturn, direction } from '../src/pages/market/model.ts'

test('시작 자산 기준으로 보합, 수익, 손실을 구분한다', () => {
  for (const [total, rate, color] of [
    [10_000_000, '0.00%', ''],
    [10_640_000, '+6.40%', 'gain'],
    [9_994_150, '-0.06%', 'loss'],
    [0, '-100.00%', 'loss'],
    [25_000_000, '+150.00%', 'gain'],
  ]) {
    assert.equal(assetReturn(total), rate)
    assert.equal(direction(rate), color)
  }
})

test('양쪽 부호에 같은 반올림을 적용하고 소액 수수료도 표시한다', () => {
  assert.equal(assetReturn(10_000_500), '+0.01%')
  assert.equal(assetReturn(9_999_500), '-0.01%')
  assert.equal(assetReturn(9_999_988), '-0.00012%')
  assert.equal(assetReturn(10_000_100), '+0.001%')
  assert.equal(assetReturn(NaN), '–')
})
