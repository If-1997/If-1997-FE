import assert from 'node:assert/strict'
import { test } from 'node:test'
import { soloSession } from '../src/pages/market/soloSession.ts'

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
  session = soloSession(user, value => { board = value; ready.resolve() }, ready.reject, ready.reject)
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
  send(0, 85, 'CANDLE', candle(52))
  send(0, 86, 'RANKING_UPDATED', { turn: 1, rankings: [{asset: 1700, rank: 1}] })
  send(1, 8, 'PORTFOLIO_UPDATED', assets(52, 1600))
  assert.equal(board.total, 1700)
  send(0, 87, 'GAME_FINISHED', { gameId: 'other' })
  assert.equal(board.phase, 'PLAYBACK')
  send(0, 88, 'GAME_FINISHED', { gameId: user.gameId })
  assert.equal(board.phase, 'FINISHED')
  assert.deepEqual(board.finishedGame, { gameId: user.gameId, asset: 1700, rank: 1 })
})
