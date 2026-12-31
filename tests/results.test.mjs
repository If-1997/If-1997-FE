import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gameResults, memberStats, formatRate, guestStats, saveGuestGame, signedProfit } from '../src/features/records/results.ts'
import { guestForNewGame } from '../src/features/auth/authApi.ts'

const guest = { type: 'GUEST', id: 'guest-1', nickname: '별나무', mode: null, roomId: null, gameId: null }

test('함께 하기 공동 1등과 좌석 순서를 유지하고 같은 이름이어도 내 좌석의 결과를 찾는다', async t => {
  const rankings = [
    {seat:3,nickname:'별나무',asset:11_000_000,rank:1,outcome:'SURVIVED'},
    {seat:0,nickname:'같은금액',asset:11_000_000,rank:1,outcome:'SURVIVED'},
    {seat:2,nickname:'별나무',asset:9_000_000,rank:2,outcome:'BARELY'},
  ]
  const scenario = {crisis:'NORMAL',recovery:'FAST',boomSector:'INTERNET'}
  const rumors = [{seat:0,turn:1,genuine:true},{seat:2,turn:1,genuine:false}]
  t.mock.method(globalThis,'fetch', async () => Response.json({gameId:'game',rankings,scenario,rumors}))
  assert.deepEqual(await gameResults('game',2),{player:rankings[2],rankings,reveal:{scenario,rumors:[rumors[1]]}})
  await assert.rejects(gameResults('game',1))
  rankings[0].seat = 2
  await assert.rejects(gameResults('game',2))
})

test('장 마감 손익은 원 단위로 표시하고 수익과 손실을 구분한다', () => {
  assert.equal(signedProfit(50_252_450), '+252,450')
  assert.equal(signedProfit(50_000_000), '0')
  assert.equal(signedProfit(49_999_999), '-1')
  assert.equal(signedProfit(0), '-50,000,000')
})

test('이번 판의 혼자 하기 결과만 받는다', async t => {
  const player = { nickname: guest.nickname, rank: 1, asset: 10_252_450, outcome: 'SURVIVED' }
  const result = { gameId: 'final', rankings: [player] }
  t.mock.method(globalThis, 'fetch', async path => {
    assert.equal(path, '/api/games/final/result')
    return Response.json(result)
  })
  assert.deepEqual((await gameResults('final')).player, player)
  result.gameId = 'other'
  await assert.rejects(gameResults('final'))
  result.gameId = 'final'
  result.rankings.push(player)
  await assert.rejects(gameResults('final'))
})

test('손님 ID와 모드별로 최근 10판과 최고 기록을 분리하고 중복 마감을 한 번만 저장한다', t => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const oldKey = 'if1997-recent-v1:guest-1:SINGLE'
  const old = JSON.stringify({ plays: 4, wins: 2, bestAsset: 90_000_000, recent: [] })
  const data = new Map([[oldKey, old]])
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => data.get(key), setItem: (key, value) => data.set(key, value),
  } })
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  })
  assert.equal(guestStats(guest, 'SINGLE').plays, 0)
  const first = { gameId: 'game-0', rank: 1, asset: 12_000_000 }
  saveGuestGame(guest, 'SINGLE', first)
  saveGuestGame(guest, 'SINGLE', { ...first, outcome: 'SURVIVED' })
  saveGuestGame(guest, 'SINGLE', first)
  assert.equal(guestStats(guest, 'SINGLE').recent[0].outcome, 'SURVIVED')
  for (let i = 1; i <= 10; i++) {
    saveGuestGame(guest, 'SINGLE', { gameId: 'game-' + i, rank: 1, asset: 9_000_000 })
  }
  const stats = guestStats(guest, 'SINGLE')
  assert.equal(data.get(oldKey), old)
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

test('회원 기록은 모드별로 서버가 보낸 페이지와 손익을 사용한다', async t => {
  const game = { gameId: 'final', finishedAt: 1797300000000, finalAsset: 9_750_000,
    profit: -250_000, returnRate: -2.50, rank: null, outcome: 'BARELY' }
  const page = { mode: 'SINGLE', page: 2, size: 5, totalPages: 3, plays: 11, bestAsset: 11_000_000,
    averageReturn: 0.57, wins: null, winRate: null, records: [game] }
  t.mock.method(globalThis, 'fetch', async path => {
    assert.equal(path, '/api/me/stats?mode=' + page.mode + '&page=2&size=5')
    return Response.json(page)
  })
  assert.deepEqual(await memberStats('SINGLE', 2), page)
  assert.equal(formatRate(game.returnRate), '-2.50%')
  assert.equal(formatRate(page.averageReturn), '+0.57%')
  Object.assign(page, {mode: 'MULTI', wins: 3, winRate: 27.27})
  await assert.rejects(memberStats('MULTI', 2), /Invalid member history/)
  game.rank = 2
  assert.deepEqual(await memberStats('MULTI', 2), page)
})

test('완료한 판이 없는 회원의 최고 자산과 수익률은 비어 있다', async t => {
  const page = { mode: 'MULTI', page: 0, size: 5, totalPages: 0, plays: 0, bestAsset: null,
    averageReturn: null, wins: 0, winRate: null, records: [] }
  t.mock.method(globalThis, 'fetch', async () => Response.json(page))
  assert.deepEqual(await memberStats('MULTI', 0), page)
  assert.equal(formatRate(null), '–')
  await assert.rejects(memberStats('SINGLE', 0), /Invalid member history/)
})

test('함께 하기에서는 순위표의 첫 행 대신 자신의 자리를 조회한다', async t => {
  const own = { seat: 3, nickname: guest.nickname, rank: 2, asset: 8_000_000, outcome: 'BARELY' }
  t.mock.method(globalThis, 'fetch', async () => Response.json({
    gameId: 'done', rankings: [{ ...own, seat: 1, rank: 1 }, own],
  }))
  assert.deepEqual((await gameResults('done', 3)).player, own)
  await assert.rejects(gameResults('done', 2))
})

test('10인 결산에서 10번 좌석의 결과를 찾고 범위 밖 좌석과 11인 응답을 거절한다', async t => {
  const rankings = Array.from({length:10},(_,seat) => ({
    seat,rank:seat+1,nickname:'참가자'+seat,asset:50_000_000-seat,outcome:'SURVIVED',
  }))
  t.mock.method(globalThis,'fetch', async () => Response.json({gameId:'game',rankings}))
  assert.deepEqual((await gameResults('game',9)).player, rankings[9])
  rankings[9].seat = 10
  await assert.rejects(gameResults('game',0))
  rankings.push({...rankings[9],seat:9})
  await assert.rejects(gameResults('game',0))
})
