import { test } from 'node:test'
import assert from 'node:assert/strict'
import { orderEstimate, orderLimit } from '../src/features/trade/orderQuantity.ts'

test('수수료를 포함한 1주 가격이 있어야 매수할 수 있다', () => {
  const stock = {price: 18_500, held: 0}
  assert.equal(orderLimit('buy', 18_518, stock), 0)
  assert.equal(orderLimit('buy', 18_519, stock), 1)
  assert.deepEqual(orderEstimate('buy', stock.price, 1), {fee: 19n, total: 18_519n})
})

test('주문 전체에 한 번만 수수료를 올림하며 최대 수량의 다음 1주는 살 수 없다', () => {
  assert.equal(orderLimit('buy', 4_144_150, {price:20_000, held:200}), 207)
  assert.equal(orderLimit('buy', 10_000_000, {price:18_500, held:0}), 540)
  for (const price of [1, 999, 1000, 1_001, 6_000, 12_000, 18_500, 20_000]) {
    for (const cash of [0, 1, 999, 1_001, 4_144_150, 9_999_989, 9_999_990, 10_000_000]) {
      const max = orderLimit('buy', cash, {price, held:0})
      assert.ok(orderEstimate('buy', price, max).total <= BigInt(cash))
      assert.ok(orderEstimate('buy', price, max+1).total > BigInt(cash))
    }
  }
})

test('매도는 보유 수량을 한도로 하고 수수료를 차감한다', () => {
  assert.equal(orderLimit('sell', 0, {price: 18_500, held: 540}), 540)
  assert.equal(orderLimit('sell', 1_000_000, {price: 18_500, held: 0}), 0)
  assert.deepEqual(orderEstimate('sell', 18_500, 540), {fee:9_990n, total:9_980_010n})
})

test('거래가가 0이면 거래할 수 없고 주문은 서버 수량 범위를 넘지 않는다', () => {
  for (const side of ['buy','sell']) {
    assert.equal(orderLimit(side, 1_000, {price:0, held:10}), 0)
    assert.equal(orderLimit(side, Number.MAX_SAFE_INTEGER, {price:1, held:3_000_000_000}), 2_147_483_647)
  }
})

test('가격과 보유 수량이 남아 있어도 상장폐지 종목은 매매할 수 없다', () => {
  const stock = {price:100, held:3, defaulted:true}
  for (const side of ['buy','sell']) assert.equal(orderLimit(side,1000,stock),0)
})
