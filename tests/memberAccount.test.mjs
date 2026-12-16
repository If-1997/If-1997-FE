import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  confirmChange, currentMember, normalizedName, pendingChange, renameMember,
  startVerification, validName,
} from '../src/features/auth/memberApi.ts'

test('닉네임은 한글을 조합한 뒤 2~12자로 검사하고 이모지도 한 글자로 센다', () => {
  const check = input => validName(normalizedName(input))
  assert.equal(check(' 한 '.normalize('NFD')), false)
  assert.equal(check('한'.repeat(12).normalize('NFD')), true)
  assert.equal(check('한'.repeat(13)), false)
  assert.equal(check('🦊'), false)
  assert.equal(check('🦊곰'), true)
  assert.equal(check('하\t늘'), false)
  assert.equal(normalizedName('　하늘 '.normalize('NFD')), '하늘')
})

test('로그인한 회원이 바뀌면 변경을 중단한다', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ id:'2', type:'USER' }))
  await assert.rejects(currentMember('1'), /IDENTITY_CHANGED/)
})

test('닉네임 변경과 계정 통합은 각 API의 메서드와 필수 값만 보낸다', async t => {
  const preview = {operation:'MERGE', provider:'NAVER', sourceNickname:'노을', confirmation:'one-time'}
  const requests = []
  t.mock.method(globalThis, 'fetch', async (url, {method, body}) => {
    requests.push([method, url, body && JSON.parse(body)])
    return Response.json(method === 'GET' ? preview : {nickname:'하늘', providers:['GOOGLE','NAVER']})
  })
  await renameMember('하늘')
  const change = await pendingChange()
  assert.equal(requests.length, 2)
  await confirmChange(change)
  assert.deepEqual(requests, [
    ['PATCH', '/api/me/nickname', {nickname:'하늘'}],
    ['GET', '/api/auth/account/pending', undefined],
    ['POST', '/api/auth/account/confirm', {operation:'MERGE', confirmation:'one-time'}],
  ])
})

test('연결과 해제는 남길 계정의 인증 주소만 허용한다', async t => {
  const google = 'https://accounts.google.com/o/oauth2/v2/auth?state=test'
  const naver = 'https://nid.naver.com/oauth2.0/authorize?state=test'
  let authorizationUrl = google
  t.mock.method(globalThis, 'fetch', async () => Response.json({authorizationUrl}))
  assert.equal(await startVerification('NAVER', false), google)
  await assert.rejects(startVerification('GOOGLE', true), /ACCOUNT_VERIFICATION_FAILED/)
  authorizationUrl = naver
  assert.equal(await startVerification('GOOGLE', true), naver)
})
