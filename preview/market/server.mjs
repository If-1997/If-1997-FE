// 혼자 하기 체험용 시세와 주문은 이 로컬 서버에서만 처리한다.
import { randomUUID } from 'node:crypto'
import { createServer } from 'vite'

const samples = [
  ['늘봄전자', '전자', '중간', '높음', [12000, 11400, 12300, 12650, 11850, 11050, 12600, 12500, 13550, 13300, 12650, 13900, 14950, 14500]],
  ['별빛자동차', '자동차', '높음', '높음', [18500, 19200, 18900, 18200, 16900, 16600, 17200, 16800, 15800, 16200, 17600, 17400, 16900, 17200]],
  ['태산건설', '건설', '높음', '낮음', [9000, 9300, 8800, 8500, 8800, 8320, 7650, 8050, 7800, 6990, 7100, 6150, 5950, 6450]],
  ['다온은행', '은행', '중간', '낮음', [15000, 14100, 14800, 15000, 16100, 15100, 15500, 14100, 12200, 12500, 13200, 11800, 12900, 13000]],
  ['온누리텔레콤', '통신', '낮음', '낮음', [20000, 19600, 20300, 19800, 20500, 22200, 23000, 21500, 22100, 22800, 24100, 23900, 22100, 22800]],
  ['푸른마트', '유통', '낮음', '낮음', [6000, 5500, 5200, 5050, 5350, 5620, 5480, 5950, 6100, 6000, 6230, 6800, 6610, 6500]],
]
const offsets = [.09,-.38,.59,-.34,.81,-.93,-.27,.15,.94,-.24,-.92,.42,.65,.96,-.76,.26,.7,-.56,.22,.93,-.44,-.87,.89,-.51,.24,.78,-.09,.93,-.68,.31,-.35,.46,-.8,.17,-.43,-.51,.62,.39,-.71,.27,.13,-.24,.92,-.19,.52,-.24,.55,-.24,.62,-.89,.36,.16]
const interval = 120
const playback = interval * 52

// 한 주씩 공개하고 차트에는 최근 52주만 유지한다.
function publish(stock, week, turn, sampleIndex) {
  const open = stock.price
  const path = samples[sampleIndex][4]
  const i = Math.floor((week - 1) / 4)
  const t = ((week - 1) % 4 + 1) / 4
  const noise = offsets[(week - 1 + 7 * sampleIndex + (turn - 1) * 9) % 52]
  const next = turn === 1
    ? path[i] + (path[i + 1] - path[i]) * t + (week === 52 ? 0 : noise * 270)
    : open + Math.round(noise * 490) + ((week + sampleIndex + turn) % 3 - 1) * 110
  const close = Math.max(500, Math.round(next / 10) * 10)
  const high = Math.max(open, close) + 40 + (week * 31 % 17) * 10
  const low = Math.min(open, close) - 30 - (week * 13 % 15) * 10
  stock.bars.push({ turn, week, open, high, low, close })
  stock.bars = stock.bars.slice(-52)
  stock.price = close
  const change = Math.round((close - stock.base) * 10000 / stock.base)
  stock.change = (change > 0 ? '+' : '') + (change / 100).toFixed(2) + '%'
}

function start(client) {
  const stocks = samples.map(([name, sector, debt, exports, path]) => ({
    name, held: 0, sector, debt, exports, base: path[0], price: path[0], bars: [], change: '–',
  }))
  const game = {stocks, turn: 1, cash: 10000000, phase:'NEWS', seconds: 4, week:0,
    headlines: ['외환시장 불안 재연, 외국인 자금 이탈 가속화', '원자재 가격 안정세, 국내 산업계 숨통 트이나'],
    rumor: '구미 공단 쪽에서 들었는데 늘봄전자 야간 특근조가 두 배로 늘었다더라.'}
  let deadline = Date.now() + game.seconds * 1000
  const value = () => stocks.reduce((sum, stock) => sum + stock.price * stock.held, 0)
  function send(message = '') {
    const valuation = value()
    client.send('demo:board', {...game, valuation, total: valuation + game.cash, message})
  }
  function play() {
    if (game.phase !== 'TRADING') return
    for (const stock of stocks) stock.base = stock.price
    deadline = Date.now() + playback
    game.phase = 'PLAYBACK'
    game.seconds = Math.ceil(playback / 1000)
    game.week = 0
    send()
  }
  const orders = new Set()
  function trade({index, quantity, side, requestId}) {
    if (!requestId || orders.has(requestId)) return
    orders.add(requestId)
    const s = stocks[index]
    if (!s || game.phase !== 'TRADING' || !Number.isInteger(quantity) || quantity < 1 || quantity > 99999) return
    const amount = s.price * quantity
    const fee = Math.ceil(amount / 1000)
    if (side === 'buy') {
      if (game.cash < amount + fee) return send('주문 가능 현금이 부족합니다.')
      game.cash -= amount + fee
      s.held += quantity
    } else if (side === 'sell') {
      if (quantity > s.held) return send('보유 수량이 부족합니다.')
      game.cash += amount - fee
      s.held -= quantity
    } else return
    send(s.name + ' ' + quantity + '주 ' + (side === 'buy' ? '매수' : '매도') + ' 완료 · 수수료 ' + fee.toLocaleString('ko-KR') + '원')
  }
  const timer = setInterval(() => {
    if (game.seconds === null) return
    const left = Math.max(0, deadline - Date.now())
    const seconds = Math.ceil(left / 1000)
    if (game.phase === 'NEWS' && !left) {
      game.phase = 'TRADING'
      game.seconds = null
      return send()
    }
    const next = game.phase === 'PLAYBACK' ? Math.floor((playback - left) / interval) : game.week
    if (seconds === game.seconds && next === game.week) return
    game.seconds = seconds
    while (game.week < next) {
      game.week++
      stocks.forEach((s,i) => publish(s, game.week, game.turn, i))
      send()
    }
    if (!left) {
      if (game.turn === 10) {
        game.phase = 'FINISHED'
        const asset = value() + game.cash
        const outcome = asset >= 10_000_000 ? 'SURVIVED' : asset >= 3_000_000 ? 'BARELY' : 'BANKRUPT'
        game.finishedGame = { gameId: randomUUID(), asset, rank: 1, outcome }
        game.seconds = null
      } else {
        game.turn++
        game.phase = 'NEWS'
        game.week = 0
        game.seconds = 4
        deadline = Date.now() + game.seconds * 1000
      }
    }
    send()
  }, 80)
  send()
  return { play, trade, stop: () => clearInterval(timer) }
}

function configureServer(server) {
  const sessions = new Map()
  function stop(client) {
    sessions.get(client)?.stop()
    sessions.delete(client)
  }
  server.ws.on('demo:start', (_, client) => {
    stop(client)
    sessions.set(client, start(client))
  })
  server.ws.on('demo:stop', (_, client) => stop(client))
  server.ws.on('demo:trade', (data, client) => sessions.get(client)?.trade(data))
  server.ws.on('demo:play', (_, client) => sessions.get(client)?.play())
  server.ws.on('connection', client => client.on('close', () => {
    for (const c of sessions.keys()) if (c.socket === client) stop(c)
  }))
}

const server = await createServer({
  mode: 'market-preview',
  plugins: [{ name: 'solo-demo', configureServer }],
  server: { host: '127.0.0.1', port: 5199 },
})
await server.listen()
server.printUrls()
