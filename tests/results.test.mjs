import assert from 'node:assert/strict'
import { test } from 'node:test'
import { guestStats, saveGuestGame, signedProfit, soloResult } from '../src/pages/market/results.ts'
import { guestForNewGame } from '../src/pages/market/soloApi.ts'

const guest = { type: 'GUEST', id: 'guest-1', nickname: '별나무', mode: null, roomId: null, gameId: null }

test('장 마감 손익은 원 단위로 표시하고 수익과 손실을 구분한다', () => {
  assert.equal(signedProfit(10_252_450), '+252,450')
  assert.equal(signedProfit(10_000_000), '0')
  assert.equal(signedProfit(9_999_999), '-1')
  assert.equal(signedProfit(0), '-10,000,000')
})

test('이번 판의 혼자 하기 결과만 받는다', async t => {
  const player = { nickname: guest.nickname, rank: 1, asset: 10_252_450, outcome: 'SURVIVED' }
  const result = { gameId: 'final', rankings: [player] }
  t.mock.method(globalThis, 'fetch', async path => {
    assert.equal(path, '/api/games/final/result')
    return Response.json(result)
  })
  assert.deepEqual(await soloResult('final'), player)
  result.gameId = 'other'
  await assert.rejects(soloResult('final'))
  result.gameId = 'final'
  result.rankings.push(player)
  await assert.rejects(soloResult('final'))
})

test('손님 ID와 모드별로 최근 10판과 최고 기록을 분리하고 중복 마감을 한 번만 저장한다', t => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const data = new Map()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => data.get(key), setItem: (key, value) => data.set(key, value),
  } })
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  })
  const first = { gameId: 'game-0', rank: 1, asset: 12_000_000 }
  saveGuestGame(guest, 'SINGLE', first)
  saveGuestGame(guest, 'SINGLE', { ...first, outcome: 'SURVIVED' })
  saveGuestGame(guest, 'SINGLE', first)
  assert.equal(guestStats(guest, 'SINGLE').recent[0].outcome, 'SURVIVED')
  for (let i = 1; i <= 10; i++) {
    saveGuestGame(guest, 'SINGLE', { gameId: 'game-' + i, rank: 1, asset: 9_000_000 })
  }
  const stats = guestStats(guest, 'SINGLE')
  assert.equal(stats.plays, 11)
  assert.equal(stats.bestAsset, first.asset)
  assert.equal(stats.recent.length, 10)
  assert.equal(stats.recent[0].gameId, 'game-10')
  assert.equal(guestStats({ ...guest, id: 'guest-2' }, 'SINGLE').plays, 0)
  assert.equal(guestStats(guest, 'MULTI').plays, 0)
  saveGuestGame(guest, 'MULTI', { ...first, rank: 2 })
  assert.equal(guestStats(guest, 'MULTI').wins, 0)
  assert.equal(guestStats(guest, 'SINGLE').plays, 11)
})

test('회원, 기존 이름, 진행 중인 방은 유지하고 새 이름으로 시작하는 손님만 다시 등록한다', async t => {
  const next = { ...guest, id: 'guest-2', nickname: '여울별' }
  const calls = []
  t.mock.method(globalThis, 'fetch', async (path, init) => {
    calls.push([path, init.method, JSON.parse(init.body)])
    return path === '/api/auth/logout' ? new Response(null, { status: 204 }) : Response.json(next)
  })
  for (const user of [{ ...guest, type: 'USER' }, { ...guest, roomId: 'r', gameId: 'g', mode: 'SINGLE' },
    { ...guest, roomId: 'r', mode: 'MULTI' }]) {
    assert.equal(await guestForNewGame(user, next.nickname), user)
  }
  assert.equal(await guestForNewGame(guest, guest.nickname), guest)
  assert.equal(calls.length, 0)
  assert.deepEqual(await guestForNewGame(guest, next.nickname), next)
  assert.deepEqual(calls, [['/api/auth/logout', 'POST', {}], ['/api/auth/guest', 'POST', { nickname: next.nickname }]])
})
