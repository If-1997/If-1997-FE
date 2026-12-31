import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gameSession } from '../src/features/game/gameSession.ts'

const candle = week => ({
  turn: 1, week,
  companies: { TAESAN: { open: 100, low: 95, high: 110, close: 105 } },
})
const assets = (week, totalAsset, turn = 1) => ({ turn, week, valuation: totalAsset - 500, totalAsset })

test('복구 중·복구 후 개인 자산을 같은 주봉에 맞추고 늦은 알림은 무시한다', async t => {
  let socket
  const user = { roomId: 'room', gameId: 'game', mode: 'SINGLE' }
  const send = (subscription, seq, type, payload) => {
    const body = JSON.stringify({ type, seq, roomId: user.roomId, serverTime: 100, payload })
    socket.onmessage({data: `MESSAGE\nsubscription:${subscription}\n\n${body}\0`})
  }
  const originals = { window: globalThis.window, location: globalThis.location, WebSocket, fetch }
  let session
  t.after(() => {
    session?.stop()
    Object.assign(globalThis, originals)
  })
  globalThis.window = globalThis
  globalThis.location = { href: 'http://localhost/solo' }
  globalThis.WebSocket = class {
    constructor() {
      socket = this
      queueMicrotask(() => this.onmessage({ data: 'CONNECTED\n\n\0' }))
    }
    send() {}
    close() { this.onclose() }
  }
  globalThis.fetch = async url => {
    if (url === '/api/companies') {
      return Response.json([{ code: 'TAESAN', name: '태산건설', sector: 'CONSTRUCTION' }])
    }
    assert.equal(url, '/api/games/game/state')
    // 개인 순번 2는 방의 복구 순번 80보다 작아도 유효하다.
    send(1, 2, 'PORTFOLIO_UPDATED', assets(2, 1100))
    send(0, 81, 'CANDLE', candle(2))
    return Response.json({
      seq: 80, serverTime: 100, room: { mode: 'SINGLE' },
      loop: { turn: 1, phase: 'PLAYBACK', phaseEndsAt: null },
      market: { news: [{ turn: 1, news: [], startPrices: { TAESAN: 100 } }],
        revealedCandles: [candle(1)], myRumors: [] },
      ledger: { cash: 500, holdings: { TAESAN: 5 }, valuation: 500, totalAsset: 1000 },
    })
  }
  let board
  const ready = Promise.withResolvers()
  session = gameSession(user, value => { board = value; ready.resolve() }, ready.reject, ready.reject)
  await ready.promise
  assert.deepEqual([board.week, board.total, board.valuation], [2, 1100, 600])
  send(1, 3, 'PORTFOLIO_UPDATED', assets(3, 1300))
  send(1, 4, 'PORTFOLIO_UPDATED', assets(4, 1200))
  assert.equal(board.total, 1100)
  send(0, 82, 'CANDLE', candle(3))
  assert.equal(board.total, 1300)
  send(0, 83, 'CANDLE', candle(4))
  assert.equal(board.total, 1200)
  send(0, 84, 'CANDLE', candle(5))
  send(1, 5, 'PORTFOLIO_UPDATED', assets(5, 900))
  send(1, 6, 'PORTFOLIO_UPDATED', assets(3, 1300))
  send(1, 7, 'PORTFOLIO_UPDATED', assets(5, 1400, 2))
  assert.deepEqual([board.total, board.valuation, board.cash], [900, 400, 500])
  for (let week = 6; week <= 52; week++) send(0, 79 + week, 'CANDLE', candle(week))
  send(0, 132, 'RANKING_UPDATED', { turn: 1, rankings: [{asset: 1700, rank: 1}] })
  send(1, 8, 'PORTFOLIO_UPDATED', assets(52, 1600))
  assert.equal(board.total, 1700)
  send(0, 133, 'GAME_FINISHED', { gameId: 'other' })
  assert.equal(board.phase, 'PLAYBACK')
  send(0, 134, 'GAME_FINISHED', { gameId: user.gameId })
  assert.equal(board.phase, 'FINISHED')
  assert.deepEqual(board.finishedGame, { gameId: user.gameId, asset: 1700, rank: 1 })
})

async function connectedGame(t, mode, onRequest, restore, portfolio,
  companies = [{code:'TAESAN', name:'태산건설', sector:'CONSTRUCTION'}], beforeFirstState) {
  const original = { window: globalThis.window, location: globalThis.location, WebSocket, fetch }
  let socket, session, board
  const sent = []
  const phases = []
  t.after(() => {
    session?.stop()
    Object.assign(globalThis, original)
  })
  globalThis.window = globalThis
  globalThis.location = { href: 'http://localhost/solo' }
  globalThis.WebSocket = class {
    static OPEN = 1
    readyState = 1
    constructor() {
      socket = this
      queueMicrotask(() => this.onmessage({ data: 'CONNECTED\n\n\0' }))
    }
    send(data) { sent.push(data) }
    close() { this.onclose() }
  }
  function receive(seq, type, payload, subscription = 0) {
    const body = JSON.stringify({ type, seq, roomId: 'room', serverTime: 1000, payload })
    socket.onmessage({data: 'MESSAGE\nsubscription:' + subscription + '\n\n' + body + '\0'})
  }
  const snapshot = {
    seq: 20, serverTime: 1000, room: { mode, hostSeat: 2, participants: [
      {seat: 2, nickname: '나', connected:true}, {seat: 3, nickname:'손님', connected:true},
    ] },
    loop: { turn: 1, phase: mode === 'MULTI' ? 'TRADING' : 'PLAYBACK',
      phaseEndsAt: 6000, readySeats: [2], speed: 2 },
    market: { news: [{ turn: 1, news: [], startPrices: {} }], revealedCandles: [], myRumors: [] },
    ledger: { cash: 500, holdings: {}, valuation: 0, totalAsset: 500 },
  }
  globalThis.fetch = async (url, options) => {
    if (url === '/api/companies') return Response.json(companies)
    if (url === '/api/games/game/state') {
      if (board && restore) return restore(snapshot)
      if (!board && beforeFirstState) await beforeFirstState(receive)
      return Response.json(snapshot)
    }
    if (url === '/api/games/game/portfolio') return portfolio ? portfolio() : Response.json(snapshot.ledger)
    return onRequest(url, options.body && JSON.parse(options.body), receive, snapshot)
  }
  const ready = Promise.withResolvers()
  const failures = []
  session = gameSession({ mode, roomId: 'room', gameId: 'game' },
    value => { board = value; phases.push(value.phase); ready.resolve() },
    error => { failures.push(error); ready.reject(error) }, ready.reject, mode === 'MULTI' ? 2 : undefined)
  await ready.promise
  return { session, receive, sent, phases, failures, disconnect:()=>socket.close(), get board() { return board } }
}

test('함께 하기 채팅은 현재 방에만 전송하고 개인 알림 뒤에도 순번 0 오류를 표시한다', async t => {
  const game = await connectedGame(t, 'MULTI')
  assert.equal(game.session.chat('   '), false)
  assert.equal(game.session.chat('가'.repeat(201)), false)
  assert.equal(game.session.chat(' 안녕 '), true)
  assert.equal(game.sent.at(-1), 'SEND\ndestination:/app/rooms/room/chat\ncontent-type:application/json\n\n{"text":"안녕"}\0')
  game.receive(12, 'RUMOR_RECEIVED', {turn:1,text:'내 정보'}, 1)
  game.receive(0, 'ERROR', {code:'CHAT_RATE_LIMITED'}, 1)
  assert.equal(game.board.table.chatError, 'CHAT_RATE_LIMITED')
  for (let i = 0; i < 52; i++) {
    game.receive(21+i, 'CHAT', {seat:2, text:String(i), sentAt:1000+i, nickname:'나'})
  }
  assert.equal(game.board.table.chatError, undefined)
  assert.equal(game.board.table.messages.length, 50)
  assert.equal(game.board.table.messages[0].text, '2')
  assert.equal(game.board.rumor, '내 정보')
})

test('멀티 접속 상태와 준비 상태는 좌석별로 표시하고 단계 전환 시 준비만 해제한다', async t => {
  const game = await connectedGame(t, 'MULTI')
  game.receive(21, 'PLAYER_CONNECTION', {seat:3,connected:false})
  game.receive(22, 'READY_UPDATED', {readySeats:[2,3]})
  assert.deepEqual(game.board.table.readySeats,[2,3])
  game.receive(23, 'PHASE_CHANGED', {turn:1,phase:'PLAYBACK',endsAt:6000})
  assert.equal(game.board.ready,false)
  assert.deepEqual(game.board.table.readySeats,[])
  assert.deepEqual(game.board.table.participants.map(p=>p.connected),[true,false])
  const result = {turn:1,rankings:[{seat:3,rank:1,asset:900},{seat:2,rank:2,asset:800}]}
  game.receive(24, 'RANKING_UPDATED', result)
  assert.deepEqual(game.board.table.standings,result)
  assert.equal(game.board.total,800)
})

test('멀티 연결이 끊기면 재구독하고 대화와 순위, 준비 상태를 서버에서 복구한다', async t => {
  const game = await connectedGame(t,'MULTI',undefined,snapshot=>Response.json({
    ...snapshot, seq:31, chat:[{seat:3,nickname:'손님',text:'돌아왔나요?',sentAt:1234}],
    ranking:{turn:1,rankings:[{seat:2,asset:500,rank:1}]},
    loop:{...snapshot.loop,readySeats:[3]},
  }))
  game.disconnect()
  assert.equal(game.board.table.reconnecting,true)
  assert.equal(game.session.trade({index:0, side:'buy', quantity:1}), false)
  assert.equal(game.session.chat('잠깐'),false)
  await t.waitFor(()=>assert.ok(!game.board.table.reconnecting),{timeout:2500})
  assert.equal(game.board.table.messages[0].text,'돌아왔나요?')
  assert.equal(game.board.table.standings.rankings[0].asset,500)
  assert.deepEqual(game.board.table.readySeats,[3])
  assert.equal(game.board.ready,false)
  assert.equal(game.sent.filter(frame=>frame.startsWith('SUBSCRIBE')).length,4)
})

test('상태 복구 중에는 주문을 접수하지 않고 복구 후 직접 확인한 주문만 한 번 전송한다', async t => {
  const gate = Promise.withResolvers()
  const requests = []
  const game = await connectedGame(t, 'MULTI', url => {
    requests.push(url)
    return Response.json({fee:1})
  }, async snapshot => {
    await gate.promise
    return Response.json({...snapshot, seq:22})
  })
  const order = {index:0, side:'buy', quantity:1}
  game.receive(22, 'READY_UPDATED', {readySeats:[]})
  assert.equal(game.board.syncing, true)
  assert.equal(game.session.trade(order), false)
  gate.resolve()
  await t.waitFor(() => assert.ok(!game.board.syncing))
  assert.deepEqual(requests, [])
  assert.equal(game.session.trade(order), true)
  assert.equal(game.session.trade(order), false)
  await t.waitFor(() => assert.equal(game.board.orderResult, 'filled'))
  assert.deepEqual(requests, ['/api/games/game/orders'])
})

test('턴 시작 시 요청한 잔고가 늦게 도착해도 체결 후 현금과 보유 수량을 유지한다', async t => {
  const old = Promise.withResolvers()
  let reads = 0
  const game = await connectedGame(t, 'SINGLE', () => Response.json({fee:1}), undefined,
    () => ++reads === 1 ? old.promise : Response.json({cash:399, holdings:{TAESAN:1}, valuation:100, totalAsset:499}))
  game.receive(21, 'PHASE_CHANGED', {turn:2, phase:'NEWS', endsAt:null})
  game.receive(22, 'NEWS_PUBLISHED', {turn:2, news:[], startPrices:{TAESAN:100}})
  game.receive(23, 'PHASE_CHANGED', {turn:2, phase:'TRADING', endsAt:null})
  game.session.trade({index:0, side:'buy', quantity:1})
  await t.waitFor(() => assert.equal(game.board.cash, 399))
  old.resolve(Response.json({cash:500, holdings:{}, valuation:0, totalAsset:500}))
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(reads, 2)
  assert.deepEqual([game.board.cash, game.board.stocks[0].held, game.board.total], [399, 1, 499])
})

test('복구 중 주문이 체결되면 복구 전 잔고를 버리고 같은 턴의 체결 안내를 유지한다', async t => {
  const gate = Promise.withResolvers()
  let snapshots = 0
  let refreshed = false
  const ledger = {cash:399, holdings:{TAESAN:1}, valuation:100, totalAsset:499}
  const game = await connectedGame(t, 'MULTI', () => Response.json({fee:1}), async snapshot => {
    if (++snapshots === 1) {
      await gate.promise
      return Response.json({...snapshot, seq:22})
    }
    return Response.json({...snapshot, seq:22, ledger})
  }, () => {
    refreshed = true
    return Response.json(ledger)
  })
  game.session.trade({index:0, side:'buy', quantity:1})
  game.receive(22, 'READY_UPDATED', {readySeats:[]})
  await t.waitFor(() => assert.ok(refreshed))
  gate.resolve()
  await t.waitFor(() => assert.ok(!game.board.syncing))
  assert.equal(snapshots, 2)
  assert.deepEqual([game.board.cash, game.board.stocks[0].held], [399, 1])
  assert.match(game.board.message, /1주 체결/)
})

test('긴급 매도는 공개 주차에서 종목과 요청 ID만 보내고 서버 장부로 갱신한다', async t => {
  let pending = false
  const game = await connectedGame(t,'MULTI',(url,body)=>{
    assert.equal(url,'/api/games/game/emergency-sell')
    assert.deepEqual(Object.keys(body).sort(),['clientOrderId','companyCode'])
    assert.equal(body.companyCode,'TAESAN')
    assert.ok(body.clientOrderId)
    pending = true
    return Response.json({price:105,fee:1})
  },snapshot=>Response.json({...snapshot,seq:pending?24:22,
    loop:{...snapshot.loop,phase:'PLAYBACK'},
    market:{...snapshot.market,revealedCandles:[candle(1)]},
    ledger:pending ? {cash:1024,holdings:{},valuation:0,totalAsset:1024,emergencySellsLeft:2}
      : {cash:500,holdings:{TAESAN:5},valuation:525,totalAsset:1025,emergencySellsLeft:3},
  }))
  await assert.rejects(game.session.emergencySell(0),/PHASE_CLOSED/)
  game.receive(22,'CANDLE',candle(1))
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(game.board.stocks[0].held,5)
  const sale = game.session.emergencySell(0)
  await assert.rejects(game.session.emergencySell(0))
  assert.deepEqual(await sale,{price:105,fee:1})
  await new Promise(resolve=>setImmediate(resolve))
  assert.deepEqual([game.board.cash,game.board.total,game.board.stocks[0].held,game.board.emergencySellsLeft],[1024,1024,0,2])
})

test('방송 순번이 연속이어도 빠진 주봉을 한 번만 복구하고 조회 중 들어온 새 주차를 이어 붙인다', async t => {
  const gate = Promise.withResolvers()
  let requests = 0
  const game = await connectedGame(t, 'SINGLE', undefined, async snapshot => {
    requests++
    await gate.promise
    snapshot.seq = 22
    snapshot.market.revealedCandles = [candle(1), candle(2), candle(3)]
    snapshot.ledger = {cash: 500, holdings: {TAESAN: 5}, valuation: 525, totalAsset: 1025}
    return Response.json(snapshot)
  })
  game.receive(21, 'CANDLE', candle(1))
  game.receive(22, 'CANDLE', candle(3))
  game.receive(2, 'PORTFOLIO_UPDATED', assets(4, 1040), 1)
  game.receive(23, 'CANDLE', candle(4))
  assert.equal(game.board.week, 1)
  gate.resolve()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(requests, 1)
  assert.deepEqual(game.board.stocks[0].bars.map(bar => bar.week), [1, 2, 3, 4])
  assert.deepEqual([game.board.stocks[0].held, game.board.total], [5, 1040])
})

test('누락 복구 중 게임이 끝나면 뒤늦은 조회 응답이 종료 화면을 덮지 않는다', async t => {
  const gate = Promise.withResolvers()
  const game = await connectedGame(t, 'SINGLE', undefined, async snapshot => {
    await gate.promise
    return Response.json({...snapshot, seq: 22})
  })
  game.receive(22, 'CANDLE', candle(2))
  game.receive(23, 'GAME_FINISHED', {gameId: 'game'})
  assert.equal(game.board.phase, 'FINISHED')
  gate.resolve()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(game.board.phase, 'FINISHED')
})

test('방과 개인 알림의 순번을 각각 확인하고 멀티 준비 상태와 누락된 소문을 복구한다', async t => {
  let requests = 0
  const game = await connectedGame(t, 'MULTI', undefined, snapshot => {
    requests++
    snapshot.seq = 22
    snapshot.loop.readySeats = []
    snapshot.market.myRumors = [{turn:1, text:'소문 복원'}]
    return Response.json(snapshot)
  })
  game.receive(22, 'READY_UPDATED', {readySeats: []})
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(game.board.ready, false)
  game.receive(2, 'RUMOR_RECEIVED', {turn:1, text:'새 알림'}, 1)
  assert.equal(game.board.rumor, '새 알림')
  assert.equal(requests, 1)
  game.receive(4, 'RUMOR_RECEIVED', {turn:1, text:'소문 복원'}, 1)
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(requests, 2)
  assert.equal(game.board.rumor, '소문 복원')
})

test('혼자 하기는 뉴스 대기 화면 없이 다음 턴의 거래 화면에 뉴스와 삐삐를 함께 표시한다', async t => {
  const game = await connectedGame(t, 'SINGLE')
  game.receive(21, 'PHASE_CHANGED', {turn: 2, phase: 'NEWS', endsAt: null})
  game.receive(22, 'NEWS_PUBLISHED', {turn: 2, news: [{headline: '올해의 소식', body: '본문'}, {headline: '다음 기사'}], startPrices: {}})
  game.receive(23, 'RUMOR_RECEIVED', {turn: 2, text: '올해의 소문'})
  assert.equal(game.board.phase, 'PLAYBACK')
  game.receive(24, 'PHASE_CHANGED', {turn: 2, phase: 'TRADING', endsAt: null})
  assert.deepEqual([game.board.turn, game.board.phase, game.board.seconds], [2, 'TRADING', null])
  assert.deepEqual(game.board.articles, [{headline: '올해의 소식', body: '본문'}, {headline: '다음 기사', body: undefined}])
  assert.equal(game.board.rumor, '올해의 소문')
})

test('9종목과 세 기사를 서버 순서대로 표시하고 공개된 제목·본문만 전달한다', async t => {
  const companies = [
    ...Array.from({length:6}, (_, i) => ({code:'TEST'+i, name:'기업'+i, sector:'CONSTRUCTION'})),
    {code:'GEUMBYEOL', name:'금별화학', sector:'CHEMICALS'},
    {code:'HANBYEOL', name:'한별조선', sector:'SHIPBUILDING'},
    {code:'SAEBYEOL', name:'새별증권', sector:'SECURITIES'},
  ]
  const game = await connectedGame(t, 'MULTI', undefined, undefined, undefined, companies)
  const articles = [1,2,3].map(n => ({headline:'제목 '+n, body:'본문 '+n}))
  game.receive(21, 'PHASE_CHANGED', {turn:2, phase:'NEWS', endsAt:16000})
  game.receive(22, 'NEWS_PUBLISHED', {
    turn:2, news:articles.map(item => ({...item, id:'unused'})),
    startPrices:Object.fromEntries(companies.map((company,i) => [company.code, 100 + i])),
  })
  assert.deepEqual(game.board.articles, articles)
  assert.equal(game.board.stocks.length, 9)
  assert.deepEqual(game.board.stocks.slice(6).map(s => [s.name, s.sector, s.price]),
    [['금별화학','화학',106], ['한별조선','조선',107], ['새별증권','증권',108]])
})

test('함께 하기는 뉴스 확인 시간과 거래 시작을 구분한다', async t => {
  const game = await connectedGame(t, 'MULTI')
  game.receive(21, 'PHASE_CHANGED', {turn: 2, phase: 'NEWS', endsAt: 16000})
  game.receive(22, 'NEWS_PUBLISHED', {turn: 2, news: [], startPrices: {}})
  assert.deepEqual([game.board.phase, game.board.seconds], ['NEWS', 15])
  game.receive(23, 'PHASE_CHANGED', {turn: 2, phase: 'TRADING', endsAt: 31000})
  assert.deepEqual([game.board.phase, game.board.seconds], ['TRADING', 30])
})

test('배속 변경 전후 남은 게임 시간은 이어지고 지연된 이전 알림은 무시한다', async t => {
  const requests = []
  const game = await connectedGame(t, 'SINGLE', (url, body, receive) => {
    requests.push([url, body])
    receive(21, 'READY_UPDATED', {readySeats: []})
    receive(22, 'SPEED_CHANGED', {speed: 1, phaseEndsAt: 10900})
    return new Response(null, {status: 204})
  })
  assert.deepEqual([game.board.speed, game.board.seconds], [2, 10])
  await game.session.changeSpeed(2)
  await game.session.changeSpeed(1)
  assert.equal(requests.length, 1)
  const [[url, body]] = requests
  assert.equal(url, '/api/games/game/speed')
  assert.equal(body.speed, 1)
  assert.ok(body.requestId.length > 0 && body.requestId.length <= 64)
  game.receive(21, 'SPEED_CHANGED', {speed: 2, phaseEndsAt: 6000})
  assert.deepEqual([game.board.speed, game.board.seconds, game.board.changingSpeed], [1, 10, false])
})

test('배속 알림이 없으면 상태를 재조회하고 실패한 요청은 화면에 반영하지 않는다', async t => {
  const game = await connectedGame(t, 'SINGLE', (_, body, _receive, state) => {
    if (body.speed === 2) return Response.json({code: 'SPEED_LIMIT'}, {status: 429})
    state.seq++
    state.loop.speed = 1
    state.loop.phaseEndsAt = 11000
    return new Response(null, {status: 204})
  })
  await game.session.changeSpeed(1)
  assert.deepEqual([game.board.speed, game.board.seconds], [1, 10])
  await game.session.changeSpeed(2)
  assert.equal(game.board.speed, 1)
  assert.match(game.board.speedError, /한도/)
})

test('함께 하기는 배속을 요청하지 않고 내 준비 상태와 내 최종 순위만 사용한다', async t => {
  const requests = []
  const game = await connectedGame(t, 'MULTI', (url, body) => {
    requests.push([url, body.ready])
    return new Response(null, {status: 204})
  })
  assert.equal(game.board.ready, true)
  await game.session.changeSpeed(1)
  assert.equal(game.board.speed, undefined)
  await game.session.play()
  assert.deepEqual(requests, [['/api/games/game/ready', false]])
  game.receive(21, 'READY_UPDATED', {readySeats: [1]})
  assert.equal(game.board.ready, false)
  game.receive(22, 'RANKING_UPDATED', {turn: 1, rankings: [
    {seat: 1, rank: 1, asset: 9900}, {seat: 2, rank: 2, asset: 700},
  ]})
  game.receive(23, 'GAME_FINISHED', {gameId: 'game'})
  assert.deepEqual(game.board.finishedGame, {gameId: 'game', rank: 2, asset: 700})
})

for (const mode of ['SINGLE','MULTI']) {
  test(mode + ' 첫해부터 10년간의 공개 주봉을 복원하고 실시간 마지막 주를 이어 붙인다', async t => {
    const game = await connectedGame(t, mode, undefined, snapshot => {
      snapshot.loop.turn = 10
      snapshot.loop.phase = 'PLAYBACK'
      snapshot.seq = 22
      snapshot.market.news = Array.from({length:10}, (_,i) => ({
        turn:i+1, news:[{headline:'연도 '+(i+1),body:'기사 '+(i+1)}], startPrices:{TAESAN:100},
      }))
      snapshot.market.revealedCandles = Array.from({length:519}, (_,i) => ({
        ...candle(i%52+1), turn:Math.floor(i/52)+1,
      }))
      return Response.json(snapshot)
    })
    game.receive(22, 'CANDLE', {...candle(51),turn:10})
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(game.board.stocks[0].bars.length,519)
    game.receive(23, 'CANDLE', {...candle(52),turn:10})
    const bars = game.board.stocks[0].bars
    assert.equal(bars.length,520)
    assert.deepEqual([bars[0].turn,bars[0].week,bars.at(-1).turn,bars.at(-1).week],[1,1,10,52])
    assert.deepEqual(game.board.articles,[{headline:'연도 10',body:'기사 10'}])
  })
}

for (const mode of ['SINGLE', 'MULTI']) {
  test(mode+' 상장폐지는 공개 시 한 번만 알리고 다음 턴에도 주문을 받지 않는다', async t => {
    const game = await connectedGame(t, mode)
    game.receive(21,'PHASE_CHANGED',{turn:1,phase:'PLAYBACK',endsAt:null})
    game.receive(22,'CANDLE',candle(1))
    assert.ok(!game.board.stocks[0].defaulted)
    const event = {companyCode:'TAESAN', turn:1, week:1}
    game.receive(23,'COMPANY_DEFAULTED',event)
    game.receive(24,'COMPANY_DEFAULTED',event)
    assert.deepEqual(game.board.newlyDefaulted,['태산건설'])
    assert.equal(game.board.stocks[0].defaulted,true)
    if (mode === 'MULTI') await assert.rejects(game.session.emergencySell(0), /COMPANY_DEFAULTED/)
    game.receive(25,'PHASE_CHANGED',{turn:2,phase:'NEWS',endsAt:null})
    game.receive(26,'NEWS_PUBLISHED',{turn:2,news:[],startPrices:{TAESAN:0}})
    game.receive(27,'PHASE_CHANGED',{turn:2,phase:'TRADING',endsAt:null})
    assert.equal(game.board.turn,2)
    assert.deepEqual(game.board.newlyDefaulted,['태산건설'])
    assert.equal(game.board.stocks[0].defaulted,true)
    for (const side of ['buy','sell']) assert.equal(game.session.trade({index:0,side,quantity:1}),false)
  })
}

test('누락된 상장폐지는 서버 상태로 복구하고 도장 연출은 재생하지 않는다', async t => {
  const game = await connectedGame(t,'MULTI',undefined,snapshot => {
    snapshot.seq = 24
    snapshot.market.defaultedCompanies = ['TAESAN']
    return Response.json(snapshot)
  })
  game.receive(21,'CHAT',{seat:2,text:'hello',sentAt:1000})
  game.receive(24,'CHAT',{seat:2,text:'hello',sentAt:2000})
  await t.waitFor(()=>assert.equal(game.board.stocks[0].defaulted,true))
  assert.equal(game.board.newlyDefaulted,undefined)
  assert.equal(game.session.trade({index:0,side:'sell',quantity:1}),false)
})

test('52주차 상장폐지 공시는 장 마감이 즉시 와도 유지하고 시간이 지나면 표시만 남긴다', async t => {
  const game = await connectedGame(t,'SINGLE')
  for (let week=1; week<=52; week++) game.receive(20+week,'CANDLE',candle(week))
  game.receive(73,'COMPANY_DEFAULTED',{companyCode:'TAESAN',turn:1,week:52})
  game.receive(74,'GAME_FINISHED',{gameId:'game'})
  assert.equal(game.board.phase,'FINISHED')
  assert.deepEqual(game.board.newlyDefaulted,['태산건설'])
  await t.waitFor(()=>assert.equal(game.board.newlyDefaulted,undefined),{timeout:3000})
  assert.equal(game.board.stocks[0].defaulted,true)
})

for (const mode of ['SINGLE', 'MULTI']) {
  test(mode + ' 첫 상태 응답보다 종료가 빠르면 결산을 한 번만 열고 늦은 응답을 무시한다', {timeout:2000},
    async function finishesBeforeInitialState(t) {
      const gate = Promise.withResolvers()
      const game = await connectedGame(t, mode, undefined, undefined, undefined, undefined, receive => {
        receive(21, 'GAME_FINISHED', {gameId:'other'})
        receive(22, 'GAME_FINISHED', {gameId:'game'})
        return gate.promise
      })
      assert.equal(game.board.phase, 'FINISHED')
      assert.equal(game.board.finishedGame.gameId, 'game')
      assert.equal(game.board.finishedGame.asset, undefined)
      assert.equal(game.board.finishedGame.rank, undefined)
      game.receive(23, 'GAME_FINISHED', {gameId:'game'})
      gate.resolve()
      await new Promise(resolve => setImmediate(resolve))
      assert.deepEqual(game.phases, ['FINISHED'])
    })
}

const missingGame = () => Response.json({code:'GAME_NOT_FOUND'}, {status:404})
const finalResult = () => Response.json({gameId:'game', rankings:[
  {seat:2,nickname:'나',asset:52000000,rank:1,outcome:'SURVIVED'},
  {seat:3,nickname:'친구',asset:51000000,rank:2,outcome:'SURVIVED'},
]})

for (const late of [false, true]) {
  test(late ? '결산 복구 도중 종료 알림이 와도 결산을 한 번만 요청한다' : '멀티 종료 알림을 놓치면 사라진 방 대신 결산으로 복구한다',
    async function restoresMultiplayerResultOnce(t) {
      const gate = Promise.withResolvers()
      const calls = []
      const game = await connectedGame(t, 'MULTI', url => {
        calls.push(url)
        return gate.promise
      }, missingGame)
      game.receive(23,'CHAT',{seat:3,text:'끝'})
      await t.waitFor(() => assert.equal(calls.length, 1))
      if (late) game.receive(24,'GAME_FINISHED',{gameId:'game'})
      gate.resolve(finalResult())
      await t.waitFor(() => assert.equal(game.board.phase, 'FINISHED'))
      assert.equal((await game.board.finishedGame.result).player.asset, 52000000)
      assert.deepEqual(calls, ['/api/games/game/result'])
      assert.equal(game.phases.filter(phase => phase === 'FINISHED').length, 1)
      assert.deepEqual(game.failures, [])
    })
}

test('30분이 지나 결산도 만료된 멀티는 종료 화면을 만들지 않는다', async function rejectsExpiredResult(t) {
  const game = await connectedGame(t, 'MULTI', missingGame, missingGame)
  game.receive(23,'CHAT',{seat:3,text:'끝'})
  await t.waitFor(() => assert.equal(game.failures.length, 1))
  assert.deepEqual(game.failures, ['게임이 종료되었습니다.'])
  assert.ok(!game.phases.includes('FINISHED'))
})

async function failedHandshakes(t, respond) {
  const calls = []
  const game = await connectedGame(t, 'MULTI', url => {
    calls.push(url)
    return respond()
  })
  const timeout = globalThis.setTimeout
  const delays = []
  t.mock.method(globalThis, 'setTimeout', (fn, ms, ...args) => {
    if ([700,1400,2800,5600].includes(ms)) {
      delays.push(ms)
      return timeout(fn, 0, ...args)
    }
    return timeout(fn, ms, ...args)
  })
  globalThis.WebSocket = class {
    constructor() { queueMicrotask(() => this.onclose({code:1006})) }
    close() {}
  }
  game.disconnect()
  return {game, calls, delays}
}

test('소켓 재연결 소진 후 결산이 없어도 진행 중인 게임을 종료로 안내하지 않는다', async function reportsLostConnection(t) {
  const {game} = await failedHandshakes(t, missingGame)
  await t.waitFor(() => assert.equal(game.failures.length, 1))
  assert.deepEqual(game.failures, ['전산망에 연결할 수 없습니다.'])
  assert.ok(!game.phases.includes('FINISHED'))
})

test('멀티 종료 뒤 소켓 재연결이 전부 거절돼도 결산을 한 번만 복구한다', async function recoversResultAfterFailedHandshakes(t) {
  const {game, calls, delays} = await failedHandshakes(t, finalResult)
  await t.waitFor(() => assert.equal(game.board.phase, 'FINISHED'))
  assert.deepEqual(delays, [700,1400,2800,5600])
  assert.deepEqual(calls, ['/api/games/game/result'])
  assert.equal((await game.board.finishedGame.result).player.asset, 52000000)
  assert.deepEqual(game.failures, [])
})
