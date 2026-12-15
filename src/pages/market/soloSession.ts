import { roomEvents, type Envelope } from './roomEvents.ts'
import { money, type Board, type Order } from './model.ts'
import { api, RequestError, soloError, soloState, type Identity, type Portfolio, type News, type Phase, type Candle } from './soloApi.ts'

const sector = {
  ELECTRONICS:'전자', AUTOMOTIVE:'자동차', CONSTRUCTION:'건설', BANKING:'은행',
  INTERNET_TELECOM:'통신', RETAIL_FOOD:'유통',
}
const level = {LOW:'낮음', MEDIUM:'중간', HIGH:'높음'}
type Company = {code:string, name:string, sector:keyof typeof sector, debtLevel:keyof typeof level, exportLevel:keyof typeof level}
type Rankings = {turn:number, rankings:{asset:number, rank:number}[]}
type WeeklyAssets = Pick<Portfolio, 'valuation' | 'totalAsset'> & {turn:number, week:number}

// 이미 공개된 연초 거래가와 주봉 종가의 차이를 화면에 퍼센트로 표기한다.
function percent(start:number, close:number) {
  if (!start) return '–'
  return new Intl.NumberFormat('en-US', {
    style:'percent', signDisplay:'exceptZero', minimumFractionDigits:2,
  }).format((close-start)/start)
}

export function soloSession(user:Identity, update:(board:Board)=>void, fail:(text:string)=>void, conflict:()=>void) {
  let stopped = false
  let busy = false
  let room = user.roomId
  let game = user.gameId
  // 방 정보가 없는 구버전 서버는 신규 게임의 실시간 이벤트만 지원한다.
  const supportsState = 'mode' in user
  const pending: Envelope[] = []
  let restoring = supportsState
  let snapshotSeq = -1
  const upcoming = new Map<number, WeeklyAssets>()
  let ranking: Rankings | undefined
  let channel: ReturnType<typeof roomEvents> | undefined
  let companies: Company[] = []
  let initial: Record<string,number> = {}
  let portfolio: Portfolio | undefined
  let deadline: number | null = null
  let newsTurn = 0
  let rumorTurn = 0
  const board:Board = {
    phase:'NEWS', turn:1, week:0, seconds:null, cash:0, valuation:0, total:0,
    stocks:[], headlines:[], rumor:'', message:'',
  }
  const send = () => {
    if (!stopped && !restoring && portfolio && newsTurn === board.turn) update({...board})
  }
  const timer = window.setInterval(() => {
    const seconds = deadline === null ? null : Math.max(0,Math.ceil((deadline-Date.now())/1000))
    if (seconds !== board.seconds) {
      board.seconds = seconds
      send()
    }
  }, 200)
  function stop() {
    stopped = true
    window.clearInterval(timer)
    channel?.close()
    if (!supportsState && room) void api('rooms/'+room+'/leave',{}).catch(() => {})
  }
  function failed(error?: unknown) {
    if (stopped || board.phase === 'FINISHED') return
    stop()
    if (supportsState && error instanceof RequestError &&
        (error.message === 'ALREADY_IN_ROOM' || error.message === 'GAME_ALREADY_STARTED')) return conflict()
    fail(soloError(error))
  }
  async function refresh() {
    const {turn, week} = board
    const snapshot = await api<Portfolio>('games/'+game+'/portfolio')
    if (stopped || board.phase === 'FINISHED' || board.turn !== turn || board.week !== week) return
    applyPortfolio(snapshot)
    send()
  }
  function applyPortfolio(snapshot:Portfolio) {
    portfolio = snapshot
    board.cash = snapshot.cash
    board.valuation = snapshot.valuation
    board.total = snapshot.totalAsset
    board.stocks = board.stocks.map((stock,i) => ({...stock, held:snapshot.holdings[companies[i].code] ?? 0}))
  }
  function receive(event:Envelope) {
    // /state의 seq는 방 전체 방송의 순번이다. 개인 알림은 턴·주차로 대조한다.
    if (stopped || board.phase === 'FINISHED' || (!event.personal && event.seq <= snapshotSeq)) return
    if (restoring) pending.push(event)
    else apply(event)
  }
  function showWeeklyAssets(value:WeeklyAssets) {
    if (value.turn !== board.turn || board.phase !== 'PLAYBACK' ||
        !Number.isInteger(value.week) || value.week < 1 || value.week < board.week || value.week > 52 ||
        !Number.isSafeInteger(value.valuation) || !Number.isSafeInteger(value.totalAsset)) return
    if (value.week > board.week) {
      // 개인 알림이 주봉보다 먼저 와도 차트 공개 전에는 금액을 바꾸지 않는다.
      upcoming.set(value.week, value)
      return
    }
    board.valuation = value.valuation
    if (ranking?.turn !== value.turn) board.total = value.totalAsset
  }
  function apply({type, payload, serverTime}:Pick<Envelope,'type'|'payload'|'serverTime'>) {
    if (type === 'ROOM_CLOSED') return failed(new RequestError('ROOM_CLOSED'))
    if (type === 'PHASE_CHANGED') {
      const {turn, phase, endsAt} = payload as Phase
      board.phase = phase
      board.turn = turn
      board.week = 0
      upcoming.clear()
      board.message = ''
      if (rumorTurn !== turn) board.rumor = ''
      deadline = endsAt === null ? null : Date.now()+endsAt-serverTime
      board.seconds = endsAt === null ? null : Math.max(0,Math.ceil((endsAt-serverTime)/1000))
      if (!restoring && phase === 'NEWS' && game) void refresh().catch(failed)
    } else if (type === 'NEWS_PUBLISHED') {
      const {turn, news, startPrices} = payload as News
      newsTurn = turn
      board.headlines = news.map(item=>item.headline)
      initial = startPrices
      board.stocks = companies.map(({code,name,sector:key,debtLevel,exportLevel},i) => ({
        name, sector:sector[key], debt:level[debtLevel], exports:level[exportLevel],
        price:startPrices[code], held:portfolio?.holdings[code] ?? 0,
        change:board.stocks[i]?.change ?? '–', bars:board.stocks[i]?.bars ?? [],
      }))
    } else if (type === 'RUMOR_RECEIVED') {
      const rumor = payload as {turn:number,text:string}
      if (rumor.turn < board.turn) return
      rumorTurn = rumor.turn
      board.rumor = rumor.text
    } else if (type === 'PORTFOLIO_UPDATED') {
      showWeeklyAssets(payload as WeeklyAssets)
    } else if (type === 'CANDLE') {
      const {turn,week,companies:values} = payload as Candle
      if (turn !== board.turn || week <= board.week) return
      board.week = week
      const value = upcoming.get(week)
      if (value) {
        showWeeklyAssets(value)
        upcoming.delete(week)
      }
      board.stocks = board.stocks.map((stock,i) => {
        const code = companies[i].code
        const bar = values[code]
        if (!bar) return stock
        return {...stock, price:bar.close, change:percent(initial[code],bar.close),
          bars:[...stock.bars,{...bar,turn,week}].slice(-52)}
      })
    } else if (type === 'RANKING_UPDATED') {
      // 혼자 하기에서는 내 자리 하나만 존재한다. 서버가 연말에 확정한 금액이다.
      const result = payload as Rankings
      if (result.turn !== board.turn || !Number.isSafeInteger(result.rankings[0]?.asset)) return
      ranking = result
      board.total = result.rankings[0].asset
    } else if (type === 'GAME_FINISHED') {
      if (!game || (payload as {gameId:string}).gameId !== game) return
      const final = ranking?.turn === board.turn ? ranking.rankings[0] : undefined
      board.finishedGame = {gameId:game, asset:final?.asset, rank:final?.rank}
      deadline = null
      board.phase = 'FINISHED'
      board.seconds = null
      window.clearInterval(timer)
      channel?.close()
    }
    send()
  }
  async function begin() {
    companies = await api<Company[]>('companies')
    if (stopped) return
    if (!room) room = (await api<{roomId:string}>('rooms',{mode:'SINGLE'})).roomId
    if (stopped) return stop()
    channel = roomEvents(room,receive,failed)
    await channel.ready
    if (stopped) return
    if (!game) game = (await api<{gameId:string}>('rooms/'+room+'/start',{})).gameId
    if (stopped) return
    if (!supportsState) {
      await refresh()
      if (!newsTurn) window.setTimeout(() => { if (!newsTurn) failed() },3000)
      return
    }

    // 구독 후 조회해야 응답을 기다리는 동안 공개된 주봉을 놓치지 않는다.
    const {loop, market, ledger, seq, serverTime} = await soloState(game)
    if (stopped) return
    snapshotSeq = seq
    applyPortfolio(ledger)
    // 응답이 늦었을 때도 구독으로 받은 최신 서버 시각을 기준으로 남은 시간을 맞춘다.
    const now = pending.reduce((time,event) => Math.max(time,event.serverTime), serverTime)
    // 직전 연도와 올해의 공개분으로 차트의 최근 52주와 연간 등락을 복원한다.
    for (const news of market.news) {
      if (news.turn < loop.turn-1 || news.turn > loop.turn) continue
      const current = news.turn === loop.turn
      apply({type:'PHASE_CHANGED', serverTime:now, payload:{
        turn:news.turn, phase:current ? loop.phase : 'PLAYBACK', endsAt:current ? loop.phaseEndsAt : null,
      }})
      apply({type:'NEWS_PUBLISHED', serverTime, payload:news})
      for (const candle of market.revealedCandles) {
        if (candle.turn === news.turn) apply({type:'CANDLE', serverTime, payload:candle})
      }
    }
    const rumor = market.myRumors.find(item => item.turn === loop.turn)
    if (rumor) apply({type:'RUMOR_RECEIVED', serverTime, payload:rumor})
    // 구독별 순번은 서로 비교할 수 없다. 수신 순서대로 재생한 뒤 한 번만 그린다.
    for (const event of pending) {
      if (event.personal || event.seq > snapshotSeq) apply({...event, serverTime:now})
    }
    restoring = false
    pending.length = 0
    send()
  }
  queueMicrotask(() => { if (!stopped) void begin().catch(failed) })
  async function submit(order?:Order) {
    if (busy || stopped || !game || board.phase !== 'TRADING') return
    busy = true
    board.orderResult = order ? 'pending' : undefined
    board.message = '처리 중...'
    send()
    try {
      if (order) {
        const {index,side,quantity} = order
        const result = await api<{fee:number}>('games/'+game+'/orders',{
          clientOrderId:crypto.randomUUID(), companyCode:companies[index].code, side:side.toUpperCase(), quantity,
        })
        board.orderResult = 'filled'
        board.message = money(quantity)+'주 체결 · 수수료 '+money(result.fee)+'원'
        await refresh().catch(failed)
      } else {
        await api('games/'+game+'/ready',{requestId:crypto.randomUUID(), turn:board.turn, ready:true})
      }
    } catch (error) {
      if (!order) return failed(error)
      board.orderResult = 'unconfirmed'
      const code = error instanceof RequestError ? error.message : ''
      board.message = code === 'INSUFFICIENT_CASH' ? '주문 가능 현금이 부족합니다.'
        : code === 'INSUFFICIENT_SHARES' ? '보유 수량이 부족합니다.'
        : '체결 여부를 확인하세요. 보유 수량과 현금을 다시 조회했습니다.'
      await refresh().catch(failed)
    } finally {
      busy = false
    }
  }
  return {stop, trade:submit, play:()=>submit()}
}
