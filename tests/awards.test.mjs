import { test } from 'node:test'
import assert from 'node:assert/strict'
import { awardsFor } from '../src/features/records/awards.ts'

const players = ranks => ranks.map((rank,seat) => ({rank,seat,nickname:'별나무'}))

test('두 명이면 동상 없이 은·금 시상대만 보인다', () => {
  const [a,b] = players([1,2])
  assert.deepEqual(awardsFor([a,b]), {steps:[[b],[a]],rows:[]})
})

test('10인 시상대와 나머지 7명은 서버 순위를 따른다', () => {
  const list = players([1,2,3,4,5,6,7,8,9,10])
  const [a,b,c,...rest] = list
  assert.deepEqual(awardsFor(list), {steps:[[b],[a],[c]],rows:rest})
})

test('공동 순위는 트로피를 공유하고 동명이인까지 원래 순서대로 모두 표시한다', () => {
  const [a,b,c,d,e,f] = players([1,1,2,3,3,4])
  assert.deepEqual(awardsFor([a,b,c,d,e,f]), {steps:[[c],[a,b],[d,e]],rows:[a,b,d,e,f]})
  const all = players(Array(10).fill(1))
  assert.deepEqual(awardsFor(all), {steps:[all], rows:all})
})
