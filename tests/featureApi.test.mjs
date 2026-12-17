import assert from 'node:assert/strict'
import { test } from 'node:test'
import { RequestError } from '../src/api/client.ts'
import { checkNickname, getIdentity, loginUrl, signupUrl } from '../src/features/auth/authApi.ts'
import { createRoom, previewRoom, joinRoom, mySeat, startGame, abandonRoom } from '../src/features/lobby/roomApi.ts'
import { placeOrder, sellImmediately } from '../src/features/trade/tradeApi.ts'

function capture(t, ...responses) {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, {method, body, cache}) => {
    calls.push({url, method, body: body && JSON.parse(body), cache})
    return responses.shift() ?? new Response(null, {status:204})
  })
  return calls
}

test('소셜 로그인 복귀 경로와 닉네임 검색어는 한 번만 인코딩한다', async t => {
  assert.equal(loginUrl('google', true, '/join/ABC234'), '/api/auth/google/login?remember=true&returnTo=%2Fjoin%2FABC234')
  assert.equal(loginUrl('naver', false, '/solo'), '/api/auth/naver/login?remember=false&returnTo=%2Fsolo')
  assert.equal(signupUrl('naver'), '/api/auth/naver/signup')
  const calls = capture(t, Response.json({available:true}))
  assert.deepEqual(await checkNickname('별+달'), {available:true})
  assert.deepEqual(calls, [{url:'/api/auth/nickname?nickname=%EB%B3%84%2B%EB%8B%AC', method:'GET', body:undefined, cache:'no-store'}])
})

test('회원 정보는 캐시하지 않고 인증 만료는 공통 오류 타입으로 전달한다', async t => {
  const calls = capture(t, new Response(null, {status:401}))
  await assert.rejects(getIdentity(), error => error instanceof RequestError && error.message === 'UNAUTHENTICATED')
  assert.equal(calls[0].url, '/api/me')
  assert.equal(calls[0].cache, 'no-store')
})

test('두 모드의 방 생성과 초대 코드 참가, 기존 좌석 확인, 시작 및 포기 요청 형식을 유지한다', async t => {
  const joined = {roomId:'r', seat:0}
  const calls = capture(t, Response.json({roomId:'s'}), Response.json({roomId:'r'}),
    Response.json({status:'LOBBY'}), Response.json(joined), Response.json(joined), Response.json({gameId:'g'}))
  await createRoom('SINGLE')
  await createRoom('MULTI', 5)
  await previewRoom('ABC234')
  assert.deepEqual(await joinRoom('ABC234'), joined)
  assert.equal(await mySeat({inviteCode:'ABC234'}), 0)
  assert.deepEqual(await startGame('r'), {gameId:'g'})
  await abandonRoom('s')
  assert.deepEqual(calls.map(({method, url, body}) => [method, url, body]), [
    ['POST', '/api/rooms', {mode:'SINGLE'}],
    ['POST', '/api/rooms', {mode:'MULTI',maxPlayers:5}],
    ['GET', '/api/rooms/by-code/ABC234', undefined],
    ['POST', '/api/rooms/by-code/ABC234/join', {}],
    ['POST', '/api/rooms/by-code/ABC234/join', {}],
    ['POST', '/api/rooms/r/start', {}],
    ['POST', '/api/rooms/s/abandon', {}],
  ])
})

test('주문마다 고유 ID를 보내고 긴급 매도 시 가격과 수량은 보내지 않는다', async t => {
  const calls = capture(t)
  await placeOrder('g', 'TAESAN', 'buy', 12)
  await placeOrder('g', 'TAESAN', 'sell', 1)
  await sellImmediately('g', 'TAESAN')
  const ids = calls.map(call => call.body.clientOrderId)
  assert.ok(ids.every(id => typeof id === 'string' && id.length > 0))
  assert.equal(new Set(ids).size, 3)
  assert.deepEqual(calls.map(({url, method, body}) => [method, url, body]), [
    ['POST', '/api/games/g/orders', {clientOrderId:ids[0], companyCode:'TAESAN', side:'BUY', quantity:12}],
    ['POST', '/api/games/g/orders', {clientOrderId:ids[1], companyCode:'TAESAN', side:'SELL', quantity:1}],
    ['POST', '/api/games/g/emergency-sell', {clientOrderId:ids[2], companyCode:'TAESAN'}],
  ])
})

test('모드별 배정과 미참가 상태를 분리하고 구버전 응답도 지원한다', async t => {
  const single = {roomId:'s',gameId:'sg',mode:'SINGLE'}
  const multi = {roomId:'m',gameId:'mg',mode:'MULTI'}
  capture(t, ...[{...multi, single, multi}, {...single, single, multi}, {...multi,single:null,multi}, single].map(v => Response.json(v)))
  assert.equal((await getIdentity('SINGLE')).gameId, 'sg')
  assert.equal((await getIdentity('MULTI')).gameId, 'mg')
  assert.equal((await getIdentity('SINGLE')).roomId, null)
  assert.deepEqual(await getIdentity('SINGLE'),single)
})
