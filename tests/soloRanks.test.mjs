import assert from 'node:assert/strict'
import { test } from 'node:test'
import { achievedDate, getHall, getSoloRanks, moveMonth } from '../src/features/records/soloRanks.ts'

test('한국 시간 연말 자정에 달성일과 월간·연간 조회 기간을 전환한다', () => {
  const midnight = Date.parse('2027-01-01T00:00:00+09:00')
  assert.equal(achievedDate(midnight - 1, false), '12.31')
  assert.equal(achievedDate(midnight, true), '2027.01.01')
  assert.equal(moveMonth('MONTH', '2027-01', -1), '2026-12')
  assert.equal(moveMonth('MONTH', '2026-12', 1), '2027-01')
  assert.equal(moveMonth('YEAR', '2026-12', 1), '2027-01')
})

test('50위 밖 본인 순위를 유지하고 공개 목록이 50명을 초과하면 거부한다', async t => {
  const mine = {rank:51,nickname:'욱지지지지',bestAsset:30_000_000,returnRate:-40,achievedAt:1234}
  const entries = Array.from({length:50}, (_,i) => ({...mine,rank:i+1,nickname:'회원'+i}))
  const data = {period:'MONTH',entries,mine,member:true,topPercent:100,month:'2026-11',currentMonth:'2026-12',participants:51}
  t.mock.method(globalThis,'fetch', async path => {
    assert.equal(path,'/api/leaderboard?mode=SINGLE&view=hall&period=MONTH&month=2026-11')
    return Response.json(data)
  })
  assert.deepEqual((await getHall('MONTH','2026-11')).mine, mine)
  entries.push(mine)
  await assert.rejects(getHall('MONTH','2026-11'))
})

test('비동기 저장 중인 결산을 구분하고 확정 순위와 상승 폭을 서버 값 그대로 받는다', async t => {
  const rank = {rank:37,participants:328}
  const data = {month:'2026-12',monthly:rank,yearly:rank,allTime:rank,monthlyRise:15,personalBest:true}
  let count = 0
  t.mock.method(globalThis,'fetch', async path => {
    assert.equal(path,'/api/leaderboard?mode=SINGLE&view=result&gameId=game')
    return count++ ? Response.json(data) : new Response(null,{status:204})
  })
  assert.equal(await getSoloRanks('game'),undefined)
  assert.deepEqual(await getSoloRanks('game'), data)
  rank.rank = 329
  await assert.rejects(getSoloRanks('game'))
})

test('숫자여도 달력에 표시할 수 없는 달성일은 응답 검증에서 거부한다', async t => {
  const row = {rank:1,nickname:'별나무',bestAsset:70_000_000,returnRate:40,achievedAt:Number.MAX_SAFE_INTEGER}
  t.mock.method(globalThis,'fetch', async () => Response.json({
    period:'ALL',month:'2026-12',currentMonth:'2026-12',participants:1,entries:[row],member:false,mine:null,topPercent:null,
  }))
  await assert.rejects(getHall('ALL'), /Invalid solo leaderboard/)
})
