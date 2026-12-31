import assert from 'node:assert/strict'
import { test } from 'node:test'
import { reconnectTimer } from '../src/api/reconnect.ts'
import { lobbyEntry, transferredSeat } from '../src/features/lobby/lobbyEntry.ts'
import { previewRoom, getRoom, mySeat, leaveLobby, canStart, lobbySeats, createRoom, setCapacity, setLobbyReady } from '../src/features/lobby/roomApi.ts'

const lobby = { type:'USER', id:'player', mode:'MULTI', roomId:'room', gameId:null }
const free = { ...lobby, mode:null, roomId:null }
const playing = { ...lobby, gameId:'game' }

function scenario(t, ...responses) {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push(options.method + ' ' + url)
    const result = responses.shift()
    if (result instanceof Error) throw result
    return result === 204 ? new Response(null, {status:204}) : Response.json(result)
  })
  return calls
}

test('방을 만든 직후 메뉴 정보가 오래됐어도 해당 대기실에서 나간 뒤 배정 해제를 확인한다', async t => {
  const calls = scenario(t, lobby, 204, free)
  assert.deepEqual(await leaveLobby(free, 'room'), free)
  assert.deepEqual(calls, ['GET /api/me', 'POST /api/rooms/room/leave', 'GET /api/me'])
})

test('퇴장과 동시에 게임이 시작되면 성공 응답이 와도 진행 중인 판을 유지한다', async t => {
  scenario(t, lobby, 204, playing)
  assert.deepEqual(await leaveLobby(lobby, 'room'), playing)
})

test('이미 퇴장했거나 다른 방으로 이동했거나 게임이 시작되면 퇴장을 요청하지 않는다', async t => {
  const other = { ...lobby, roomId:'another' }
  const calls = scenario(t, free, other, playing)
  for (const current of [free, other, playing]) {
    assert.deepEqual(await leaveLobby(lobby, 'room'), current)
  }
  assert.deepEqual(calls, Array(3).fill('GET /api/me'))
})

test('퇴장 요청이 실패하고 자리가 남으면 전환을 막고 다시 시도할 수 있다', async t => {
  scenario(t, lobby, new TypeError('offline'), lobby, lobby, 204, free)
  await assert.rejects(leaveLobby(lobby, 'room'), /LEAVE_FAILED/)
  assert.deepEqual(await leaveLobby(lobby, 'room'), free)
})

test('응답만 유실되고 실제로 퇴장했으면 다시 요청하지 않는다', async t => {
  const calls = scenario(t, lobby, new TypeError('offline'), free)
  assert.deepEqual(await leaveLobby(lobby, 'room'), free)
  assert.equal(calls.filter(call => call.startsWith('POST')).length, 1)
})

test('다른 탭에서 계정이 바뀌면 새 계정의 방을 나가거나 혼자 하기를 시작하지 않는다', async t => {
  const calls = scenario(t, {...lobby, id:'other'}, lobby, 204, {...free, type:'GUEST'})
  await assert.rejects(leaveLobby(lobby, 'room'), /IDENTITY_CHANGED/)
  assert.deepEqual(calls, ['GET /api/me'])
  await assert.rejects(leaveLobby(lobby, 'room'), /IDENTITY_CHANGED/)
})

test('두 모드에 배정된 상태에서 멀티 대기실을 나가도 싱글은 유지된다', async t => {
  const single = {mode:'SINGLE', roomId:'solo', gameId:'solo-game'}
  const calls = scenario(t, {...lobby, single, multi:lobby}, 204, {...free, ...single, single, multi:null})
  const current = await leaveLobby(lobby, 'room')
  assert.equal(current.roomId, null)
  assert.deepEqual(current.single, single)
  assert.deepEqual(calls, ['GET /api/me','POST /api/rooms/room/leave','GET /api/me'])
})

test('정원은 필수이며 2~10명 사이 정수이고 대기실 준비는 서버가 발급한 요청 ID로 보낸다', async t => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    calls.push([path, JSON.parse(options.body)])
    return new Response(null,{status:204})
  })
  for (const invalid of [undefined, null, 1, 11, 2.5, '4']) {
    assert.throws(() => createRoom('MULTI',invalid), /INVALID_CAPACITY/)
  }
  await createRoom('MULTI',2)
  await setCapacity('r',10)
  await setLobbyReady('r','issued',true)
  await setLobbyReady('r','next',false)
  assert.deepEqual(calls, [
    ['/api/rooms',{mode:'MULTI',maxPlayers:2}],
    ['/api/rooms/r/capacity',{maxPlayers:10}],
    ['/api/rooms/r/ready',{requestId:'issued',ready:true}],
    ['/api/rooms/r/ready',{requestId:'next',ready:false}],
  ])
})

test('정원 축소와 방장 승계 후 높은 번호의 좌석도 유지하고 전원 준비한 방장만 시작한다', () => {
  const host = {seat:7,ready:true,connected:true}
  const guest = {seat:9,ready:true,connected:true}
  const room = {participants:[host,guest],hostSeat:7,status:'LOBBY',maxPlayers:3}
  assert.deepEqual(lobbySeats(room),[0,7,9])
  assert.equal(canStart(room,7),true)
  assert.equal(canStart(room,9),false)
  assert.equal(canStart({...room,participants:[host]},7),false)
  for (const player of [host,guest]) {
    player.ready = false
    assert.equal(canStart(room,7),false)
    player.ready = true
    player.connected = false
    assert.equal(canStart(room,7),false)
    player.connected = true
  }
  assert.equal(canStart({...room,status:'PLAYING'},7),false)
})

test('종료된 방은 초대 미리보기와 좌석 복구를 막고 진행 중인 방은 재접속한다', async t => {
  const finished = {status:'FINISHED',inviteCode:'ABC234'}
  const calls = scenario(t,finished,finished,{...finished,status:'PLAYING'},{seat:2})
  await assert.rejects(previewRoom('ABC234'), /ROOM_NOT_FOUND/)
  await assert.rejects(getRoom('room').then(mySeat), /ROOM_NOT_FOUND/)
  assert.deepEqual(calls,['GET /api/rooms/by-code/ABC234','GET /api/rooms/room'])
  assert.equal(await mySeat(await getRoom('room')),2)
})

test('입장 직후에는 받은 좌석을 사용하고 다른 방의 동시 조회는 한 번만 요청한다', async function reusesJoinedSeat(t) {
  const calls = scenario(t, {roomId:'other', seat:4})
  const entry = lobbyEntry()
  entry.joined('room', 0)
  assert.equal(await entry.seatFor('room', {inviteCode:'ABC234'}), 0)
  assert.equal(calls.length, 0)
  const lookup = () => entry.seatFor('other', {inviteCode:'DEF567'})
  assert.deepEqual(await Promise.all([lookup(), lookup()]), [4,4])
  assert.deepEqual(calls, ['POST /api/rooms/by-code/DEF567/join'])
})

test('게임 화면 진입 시 동일 사용자와 방의 좌석만 재사용한다', async function transfersMatchingSeat(t) {
  const calls = scenario(t, {roomId:'other', seat:3})
  const entry = lobbyEntry()
  entry.joined('room', 0)
  const transfer = entry.transfer('room', lobby)
  assert.equal(transferredSeat(playing, transfer), 0)
  assert.equal(transferredSeat({...playing, type:'GUEST'}, transfer), undefined)
  assert.equal(transferredSeat({...playing, id:'other'}, transfer), undefined)
  assert.equal(transferredSeat({...playing, roomId:'other'}, transfer), undefined)
  assert.equal(transferredSeat(playing, undefined), undefined)
  assert.equal(transferredSeat(playing, {...transfer, seat:10}), undefined)
  assert.equal(entry.transfer('other', lobby), undefined)
  assert.equal(calls.length, 0)
  await entry.seatFor('other', {inviteCode:'DEF567'})
  assert.equal(entry.transfer('other', lobby).seat, 3)
  assert.equal(calls.length, 1)
})

test('조회·시작 응답·시작 알림이 겹쳐도 방마다 한 번만 이동한다', function entersGameOncePerRoom() {
  const entry = lobbyEntry()
  const visits = []
  for (const id of ['room','room','room','next']) entry.startOnce(id, () => visits.push(id))
  assert.deepEqual(visits, ['room','next'])
})

test('좌석 재조회 실패 후에는 같은 방에서 다시 요청할 수 있다', async function retriesFailedSeatLookup(t) {
  const calls = scenario(t, new Error('offline'), {roomId:'room', seat:3})
  const entry = lobbyEntry()
  const lookup = () => entry.seatFor('room', {inviteCode:'ABC234'})
  await assert.rejects(lookup())
  assert.equal(await lookup(), 3)
  assert.equal(calls.length, 2)
})

test('재연결은 마지막 예약만 실행하고 화면에서 나가면 취소한다', function cancelsSupersededReconnects(t) {
  const original = globalThis.window
  globalThis.window = globalThis
  t.after(() => { globalThis.window = original })
  t.mock.timers.enable({apis:['setTimeout']})
  const timer = reconnectTimer()
  const calls = []
  timer.schedule(700, () => calls.push('first'))
  timer.schedule(1400, () => calls.push('second'))
  t.mock.timers.tick(1400)
  assert.deepEqual(calls, ['second'])
  timer.schedule(2000, () => calls.push('left'))
  timer.cancel()
  t.mock.timers.tick(2000)
  assert.deepEqual(calls, ['second'])
})
