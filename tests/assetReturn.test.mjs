import { test } from 'node:test'
import assert from 'node:assert/strict'
import { assetReturn, direction } from '../src/utils/format.ts'

test('시작 자산 기준으로 보합, 수익, 손실을 구분한다', () => {
  for (const [total, rate, color] of [
    [50_000_000, '0.00%', ''],
    [53_200_000, '+6.40%', 'gain'],
    [49_970_750, '-0.06%', 'loss'],
    [0, '-100.00%', 'loss'],
    [125_000_000, '+150.00%', 'gain'],
  ]) {
    assert.equal(assetReturn(total), rate)
    assert.equal(direction(rate), color)
  }
})

test('양쪽 부호에 같은 반올림을 적용하고 소액 수수료도 표시한다', () => {
  assert.equal(assetReturn(50_002_500), '+0.01%')
  assert.equal(assetReturn(49_997_500), '-0.01%')
  assert.equal(assetReturn(49_999_940), '-0.00012%')
  assert.equal(assetReturn(50_000_500), '+0.001%')
  assert.equal(assetReturn(50_000_001), '+0.000002%')
  assert.equal(assetReturn(49_999_999), '-0.000002%')
  assert.equal(assetReturn(NaN), '–')
})
