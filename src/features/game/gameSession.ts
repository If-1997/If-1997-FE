import { gameResults } from '../records/results.ts'
import { roomEvents, type Envelope } from '../../api/websocket.ts'
import { money } from '../../utils/format.ts'
import type { Board, Order, ChatLine, Standings } from './types.ts'
import { RequestError } from '../../api/client.ts'
import { reconnectTimer } from '../../api/reconnect.ts'
import { weeklyAssets, type WeeklyAssets } from './weeklyAssets.ts'
import { supportsGameState, type Identity } from '../auth/authApi.ts'
import { createRoom, leaveRoom, startGame } from '../lobby/roomApi.ts'
import { sector, level, getCompanies, type Company } from '../market/companies.ts'
import { placeOrder, sellImmediately } from '../trade/tradeApi.ts'
import { gameError, gameState, getPortfolio, setReady, setSpeed, type Portfolio, type News, type Phase, type Candle } from './gameApi.ts'

// 이미 공개된 연초 거래가와 주봉 종가의 차이를 화면에 퍼센트로 표기한다.
function percent(start:number, close:number) {
  if (!start) return '–'
  return new Intl.NumberFormat('en-US', {
    style:'percent', signDisplay:'exceptZero', minimumFractionDigits:2,
  }).format((close-start)/start)
}

export function gameSession(user:Identity, update:(board:Board)=>void, fail:(text:string)=>void, conflict:()=>void, seat?:number) {
  const multi = user.mode === 'MULTI'
  let speedSeq = -1
  let stopped = false
  let busy = false
  let room = user.roomId
  let game = user.gameId
  // 방 정보가 없는 구버전 서버는 신규 게임의 실시간 이벤트만 지원한다.
  const supportsState = supportsGameState(user)
  const pending: Envelope[] = []
  let restoring = supportsState
  let roomSeq = -1
  let privateSeq: number | undefined
  let missingSince = 0
  let ranking: Standings | undefined
  let recoveringResult: ReturnType<typeof gameResults> | undefined
  const reconnect = reconnectTimer()
  let attempts = 0
  let connectionId = 0
  let channel: ReturnType<typeof roomEvents> | undefined
  let companies: Company[] = []
  let initial: Record<string,number> = {}
  let portfolio: Portfolio | undefined
  let portfolioRevision = 0
  let deadline: number | null = null
  let newsTurn = 0
  let rumorTurn = 0
  const board:Board = {
    phase:'NEWS', turn:1, week:0, seconds:null, cash:0, valuation:0, total:0,
    seat, speed:multi ? undefined : 1, stocks:[], articles:[], rumor:'', message:'',
    table:multi ? {participants:[], readySeats:[], messages:[]} : undefined,
  }
  const assets = weeklyAssets(board)
  const send = () => {
    if (board.phase === 'FINISHED') return
    // 혼자 하기의 NEWS는 뉴스와 삐삐를 받는 순간이다. 바로 이어지는 TRADING에서 함께 그린다.
    if (!multi && board.phase === 'NEWS' && deadline === null) return
    if (!stopped && !restoring && portfolio && newsTurn === board.turn) update({...board})
  }
  // 서버 종료 시각은 실제 시간이다. 게임 시계는 배속을 바꿔도 같은 지점부터 이어진다.
  function gameSeconds(remainingMs:number) {
    return Math.max(0, Math.ceil(remainingMs * (board.speed ?? 1) / 1000))
  }
  const timer = window.setInterval(() => {
    // 전송 자체가 실패하면 seq가 증가하지 않는다. 일시적인 도착 순서 차이는 기다린다.
    const waiting = board.phase === 'PLAYBACK' && assets.waiting()
      || (!multi && board.phase === 'NEWS') || board.turn !== newsTurn
      || (deadline !== null && deadline <= Date.now())
    if (!waiting || restoring) missingSince = 0
    else if (!missingSince) missingSince = Date.now()
    else if (Date.now() - missingSince >= 800) recover()
    const seconds = deadline === null ? null : gameSeconds(deadline - Date.now())
    if (seconds !== board.seconds) {
      board.seconds = seconds
      send()
    }
  }, 100)
  let noticeTimer = 0
  function stop() {
    window.clearTimeout(noticeTimer)
    stopped = true
    reconnect.cancel()
    window.clearInterval(timer)
    channel?.close()
    if (!supportsState && room) void leaveRoom(room).catch(() => {})
  }
  function failed(error?: unknown) {
    if (stopped || board.phase === 'FINISHED') return
    const gone = error instanceof RequestError && (error.message === 'GAME_NOT_FOUND' || error.message === 'ROOM_NOT_FOUND')
    // 멀티 종료 직후에는 방과 /state가 없다. 종료 알림이 누락됐으면 참가자 결산으로만 확인한다.
    if (multi && game && seat !== undefined && gone) return recoverResult(game, error)
    stop()
    if (supportsState && error instanceof RequestError &&
        (error.message === 'ALREADY_IN_ROOM' || error.message === 'GAME_ALREADY_STARTED')) return conflict()
    fail(gameError(error))
  }
  function recoverResult(gameId:string, cause:unknown) {
    if (recoveringResult || stopped || board.phase === 'FINISHED') return
    // 끊어진 소켓의 ready 거절과 늦은 상태 응답이 결산 확인을 중단하지 않게 한다.
    connectionId++
    restoring = true
    reconnect.cancel()
    recoveringResult = gameResults(gameId, seat)
    void recoveringResult.then(() => {
      if (stopped || board.phase === 'FINISHED') return
      apply({type:'GAME_FINISHED', payload:{gameId}, serverTime:Date.now()})
    }, error => {
      if (stopped || board.phase === 'FINISHED') return
      stop()
      // 진행 중에도 결산 조회는 404다. 소켓 장애만으로 게임 종료를 확정하지 않는다.
      const resultError = error instanceof RequestError && error.message !== 'GAME_NOT_FOUND'
      fail(gameError(resultError ? error : cause))
    })
  }
  async function refresh() {
    const revision = ++portfolioRevision
    if (!game) return
    const {turn, week} = board
    // 같은 턴·주차에도 체결 전 조회가 체결 후 조회보다 늦게 끝날 수 있다.
    const current = () => revision === portfolioRevision && !stopped &&
      board.phase !== 'FINISHED' && board.turn === turn && board.week === week
    try {
      const snapshot = await getPortfolio(game)
      if (!current()) return
      applyPortfolio(snapshot)
      send()
    } catch (error) {
      if (current()) throw error
    }
  }
  function applyPortfolio(snapshot:Portfolio) {
    portfolio = snapshot
    board.emergencySellsLeft = snapshot.emergencySellsLeft
    board.cash = snapshot.cash
    board.valuation = snapshot.valuation
    board.total = snapshot.totalAsset
    board.stocks = board.stocks.map((stock,i) => ({...stock, held:snapshot.holdings[companies[i].code] ?? 0}))
  }
  function recover(minSeq = roomSeq) {
    if (!supportsState || !game || restoring || stopped || board.phase === 'FINISHED') return
    restoring = true
    if (board.stocks.length && newsTurn === board.turn) update({...board, syncing:true})
    missingSince = 0
    const id = connectionId
    void restore(game, minSeq).catch(error => { if (id === connectionId) failed(error) })
  }
  function receive(event:Envelope) {
    if (stopped || board.phase === 'FINISHED') return
    // 방 종료 시에는 이미 /state를 조회할 수 없으므로 복구 중에도 바로 처리한다.
    if (event.type === 'ROOM_CLOSED' || event.type === 'GAME_FINISHED' || event.type === 'ERROR') return apply(event)
    if (restoring) return void pending.push(event)
    const last = event.personal ? privateSeq : roomSeq
    if (last !== undefined && event.seq <= last) return
    const candle = event.type === 'CANDLE' ? event.payload as Candle : undefined
    const missedWeek = candle && (board.phase !== 'PLAYBACK' || candle.turn !== board.turn || candle.week > board.week + 1)
    if (supportsState && ((last !== undefined && event.seq > last + 1) || missedWeek)) {
      // 이 이벤트가 발행된 뒤 방 락을 잡아 읽으므로 누락을 감지한 시점까지 포함된다.
      recover(event.personal ? roomSeq : event.seq)
      return
    }
    if (event.personal) privateSeq = event.seq
    else roomSeq = event.seq
    apply(event)
  }
  function setDeadline(endsAt:number|null, serverTime:number) {
    deadline = endsAt == null ? null : Date.now()+endsAt-serverTime
    board.seconds = endsAt == null ? null : gameSeconds(endsAt - serverTime)
  }
  function apply({type, payload, serverTime, seq}:Pick<Envelope,'type'|'payload'|'serverTime'> & {seq?:number}) {
    if (type === 'ROOM_CLOSED') {
      const reason = (payload as {reason?:string})?.reason
      return failed(new RequestError(reason === 'PLAYBACK_FAILED' ? reason : 'ROOM_CLOSED'))
    }
    if (type === 'SPEED_CHANGED' && !multi) {
      const change = payload as {speed:1|2, phaseEndsAt:number|null}
      if (seq === undefined || seq <= speedSeq) return
      speedSeq = seq
      board.speed = change.speed
      board.speedError = ''
      setDeadline(change.phaseEndsAt, serverTime)
    }
    const table = board.table
    if (table && seat !== undefined) {
      if (type === 'READY_UPDATED') {
        const {readySeats} = payload as {readySeats:number[]}
        board.ready = readySeats.includes(seat)
        board.table = {...table,readySeats}
      } else if (type === 'PLAYER_CONNECTION') {
        const status = payload as {seat:number,connected:boolean}
        board.table = {...table,participants:table.participants.map(p => p.seat === status.seat ? {...p,...status} : p)}
      } else if (type === 'CHAT') {
        const line = payload as ChatLine
        board.table = {...table,messages:[...table.messages,line].slice(-50),chatError:line.seat === seat ? undefined : table.chatError}
      } else if (type === 'ERROR') {
        board.table = {...table,chatError:(payload as {code:string}).code}
      }
    }
    if (type === 'PHASE_CHANGED') {
      const {turn, phase, endsAt} = payload as Phase
      board.phase = phase
      board.turn = turn
      board.week = 0
      assets.reset()
      board.message = ''
      if (rumorTurn !== turn) board.rumor = ''
      board.ready = false
      if (table) board.table = {...table, readySeats:[]}
      setDeadline(endsAt, serverTime)
      if (!restoring && phase === 'NEWS' && game) void refresh().catch(failed)
    } else if (type === 'NEWS_PUBLISHED') {
      const {turn, news, startPrices} = payload as News
      newsTurn = turn
      board.articles = news.map(({headline, body}) => ({headline, body}))
      initial = startPrices
      board.stocks = companies.map(({code,name,sector:key,debtLevel,exportLevel},i) => ({
        code, name, sector:sector[key], debt:level[debtLevel], exports:level[exportLevel],
        defaulted:board.stocks[i]?.defaulted,
        price:startPrices[code], held:portfolio?.holdings[code] ?? 0,
        change:board.stocks[i]?.change ?? '–', bars:board.stocks[i]?.bars ?? [],
      }))
    } else if (type === 'RUMOR_RECEIVED') {
      const rumor = payload as {turn:number,text:string}
      if (rumor.turn < board.turn) return
      rumorTurn = rumor.turn
      board.rumor = rumor.text
    } else if (type === 'PORTFOLIO_UPDATED') {
      assets.receive(payload as WeeklyAssets, ranking?.turn)
    } else if (type === 'CANDLE') {
      const {turn,week,companies:values} = payload as Candle
      if (turn !== board.turn || week <= board.week) return
      board.week = week
      assets.reveal(week, ranking?.turn)
      board.stocks = board.stocks.map((stock,i) => {
        const code = companies[i].code
        const bar = values[code]
        if (!bar) return stock
        return {...stock, price:bar.close, change:percent(initial[code],bar.close),
          bars:[...stock.bars,{...bar,turn,week}]}
      })
    } else if (type === 'COMPANY_DEFAULTED') {
      const {companyCode,turn,week} = payload as {companyCode:string,turn:number,week:number}
      const stock = board.stocks.find(item => item.code === companyCode)
      if (!stock || stock.defaulted || turn !== board.turn || week > board.week) return
      board.stocks = board.stocks.map(item => item === stock ? {...item,defaulted:true} : item)
      // 같은 시점에 여러 종목이 폐지되면 하나의 안내로 묶는다.
      board.newlyDefaulted = [...(board.newlyDefaulted ?? []), stock.name]
      window.clearTimeout(noticeTimer)
      noticeTimer = window.setTimeout(() => {
        board.newlyDefaulted = undefined
        if (board.phase === 'FINISHED' && !stopped) update({...board})
        else send()
      }, 1900)
    } else if (type === 'RANKING_UPDATED') {
      const result = payload as Standings
      const mine = multi ? result.rankings.find(row => row.seat === seat) : result.rankings[0]
      if (result.turn !== board.turn || !mine || !Number.isSafeInteger(mine.asset)) return
      ranking = result
      if (table) board.table = {...table,standings:result}
      board.total = mine.asset
    } else if (type === 'GAME_FINISHED') {
      if (!game || (payload as {gameId:string}).gameId !== game) return
      // 복구 응답보다 종료 알림이 먼저 오면 마지막 화면을 즉시 보여 준다.
      restoring = false
      const final = ranking?.turn === board.turn ? (multi ? ranking.rankings.find(row => row.seat === seat) : ranking.rankings[0]) : undefined
      board.finishedGame = {gameId:game, asset:final?.asset, rank:final?.rank}
      // 복구 요청 도중 실제 종료 알림이 도착해도 결산 창은 같은 요청을 사용한다.
      if (recoveringResult) {
        board.gameId = game
        board.finishedGame = {gameId:game, result:recoveringResult}
      }
      deadline = null
      board.phase = 'FINISHED'
      board.seconds = null
      window.clearInterval(timer)
      reconnect.cancel()
      pending.length = 0
      channel?.close()
      // 첫 /state가 오기 전에도 결산은 gameId만으로 조회할 수 있다.
      update({...board})
      return
    }
    send()
  }
  function disconnected(error?:unknown) {
    if (stopped || board.phase === 'FINISHED') return
    if (!multi || !game || error instanceof RequestError) return failed(error)
    if (recoveringResult) return
    if (attempts >= 4) return recoverResult(game, error)
    connectionId++
    restoring = true
    pending.length = 0
    if (board.table && board.stocks.length) {
      board.table = {...board.table, reconnecting:true}
      update({...board, syncing:true})
    }
    reconnect.schedule(700 * 2 ** attempts++, () => void connect().catch(failed))
  }
  async function begin() {
    companies = await getCompanies()
    if (stopped) return
    if (multi && (!room || !game || seat === undefined)) throw new RequestError('INCOMPLETE_STATE')
    if (!room) room = (await createRoom('SINGLE')).roomId
    if (stopped) return stop()
    await connect()
  }
  async function connect() {
    if (!room || stopped) return
    const id = ++connectionId
    channel = roomEvents(room,receive,disconnected)
    try { await channel.ready } catch (error) {
      if (connectionId === id) failed(error)
      return
    }
    if (stopped || id !== connectionId) return
    if (!game) game = (await startGame(room)).gameId
    board.gameId = game
    if (stopped) return
    if (!supportsState) {
      await refresh()
      if (!newsTurn) window.setTimeout(() => { if (!newsTurn) failed() },3000)
      return
    }

    try { await restore(game) } catch (error) {
      if (id !== connectionId || stopped || board.phase === 'FINISHED') return
      if (multi && !(error instanceof RequestError)) {
        channel?.close()
        return disconnected(error)
      }
      throw error
    }
  }
  // 최초 입장과 누락 복구 모두 같은 구독을 유지하고, 조회 중 도착한 알림을 뒤에 반영한다.
  async function restore(gameId:string, minSeq = roomSeq): Promise<void> {
    const id = connectionId
    const revision = ++portfolioRevision
    const {loop, market, ledger, room:info, chat, ranking:latest, seq, serverTime} = await gameState(gameId, multi ? 'MULTI' : 'SINGLE')
    if (stopped || id !== connectionId || board.phase === 'FINISHED') return
    // 복구 요청 도중 기존 주문이 완료되면 체결 이후 시점의 장부로 다시 맞춘다.
    if (revision !== portfolioRevision) return restore(gameId, minSeq)
    if (seq < minSeq) throw new RequestError('INCOMPLETE_STATE')
    roomSeq = seq
    privateSeq = undefined
    ranking = latest ?? undefined
    attempts = 0
    // 차트 복원 과정에서 이전 턴부터 단계를 재생해도 현재 주문의 처리 결과는 유지한다.
    const orderMessage = loop.turn === board.turn && loop.phase === 'TRADING' ? board.message : ''
    board.stocks = []
    board.rumor = ''
    rumorTurn = 0
    if (!multi) board.speed = loop.speed ?? 1
    applyPortfolio(ledger)
    // 응답이 늦었을 때도 구독으로 받은 최신 서버 시각을 기준으로 남은 시간을 맞춘다.
    const now = pending.reduce((time,event) => Math.max(time,event.serverTime), serverTime)
    // 첫해부터 서버가 공개한 주봉만 복원한다.
    for (const news of market.news) {
      if (news.turn < 1 || news.turn > loop.turn) continue
      const current = news.turn === loop.turn
      apply({type:'PHASE_CHANGED', serverTime:now, payload:{
        turn:news.turn, phase:current ? loop.phase : 'PLAYBACK', endsAt:current ? loop.phaseEndsAt : null,
      }})
      apply({type:'NEWS_PUBLISHED', serverTime, payload:news})
      for (const candle of market.revealedCandles) {
        if (candle.turn === news.turn) apply({type:'CANDLE', serverTime, payload:candle})
      }
    }
    // 복구한 종목은 표시만 유지하고 과거 알림을 재생하지 않는다.
    const defaulted = new Set(market.defaultedCompanies)
    board.stocks = board.stocks.map(stock => ({...stock,defaulted:!!stock.code && defaulted.has(stock.code)}))
    board.message = orderMessage
    assets.reset(board.week)
    if (seat !== undefined) board.ready = loop.readySeats.includes(seat)
    if (multi) board.table = {
      participants:info.participants ?? [], readySeats:loop.readySeats,
      messages:chat?.slice(-50) ?? [], standings:ranking,
    }
    const rumor = market.myRumors.find(item => item.turn === loop.turn)
    if (rumor) apply({type:'RUMOR_RECEIVED', serverTime, payload:rumor})
    restoring = false
    if (info.status === 'FINISHED') return apply({type:'GAME_FINISHED',payload:{gameId},serverTime})
    for (const event of pending.splice(0)) {
      if (event.personal || event.seq > seq) receive({...event, serverTime:now})
    }
    send()
  }
  queueMicrotask(() => { if (!stopped) void begin().catch(failed) })
  function canSubmit() {
    return !busy && !restoring && !stopped && board.phase === 'TRADING'
  }
  function trade(order:Order) {
    if (!game || !canSubmit() || board.stocks[order.index]?.defaulted) return false
    void submit(game, order)
    return true
  }
  async function submit(gameId: string, order?: Order) {
    busy = true
    board.orderResult = order ? 'pending' : undefined
    board.message = '처리 중...'
    send()
    try {
      if (order) {
        const {index,side,quantity} = order
        const result = await placeOrder(gameId, companies[index].code, side, quantity)
        board.orderResult = 'filled'
        board.message = money(quantity)+'주 체결 · 수수료 '+money(result.fee)+'원'
        await refresh().catch(failed)
      } else {
        await setReady(gameId, board.turn, !board.ready)
        board.message = ''
        send()
      }
    } catch (error) {
      if (multi && error instanceof RequestError && error.message === 'PHASE_CLOSED') {
        board.orderResult = undefined
        board.message = ''
        return recover()
      }
      if (!order || (error instanceof RequestError && error.message === 'UNAUTHENTICATED')) return failed(error)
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
  async function changeSpeed(speed:1|2) {
    if (multi || stopped || !game || board.changingSpeed || board.speed === speed || board.phase === 'FINISHED') return
    board.changingSpeed = true
    board.speedError = ''
    send()
    try {
      await setSpeed(game, speed)
      // 204에는 종료 시각이 없다. 이벤트가 아직 안 왔거나 누락되면 서버 상태로 확인한다.
      if (!stopped && board.speed !== speed) {
        const snapshot = await gameState(game)
        if (snapshot.seq >= speedSeq) {
          speedSeq = snapshot.seq
          board.speed = snapshot.loop.speed
          if (board.turn === snapshot.loop.turn && board.phase === snapshot.loop.phase) {
            setDeadline(snapshot.loop.phaseEndsAt, snapshot.serverTime)
          }
        }
      }
    } catch (error) {
      if (error instanceof RequestError && error.message === 'UNAUTHENTICATED') return failed(error)
      board.speedError = error instanceof RequestError && error.message === 'SPEED_LIMIT'
        ? '배속 변경 한도에 도달했습니다.' : '배속을 확인할 수 없습니다. 다시 시도해 주세요.'
    } finally {
      board.changingSpeed = false
      send()
    }
  }
  async function emergencySell(index:number) {
    if (board.stocks[index]?.defaulted) throw new RequestError('COMPANY_DEFAULTED')
    if (!multi || busy || stopped || restoring || !game || board.phase !== 'PLAYBACK' ||
        board.week < 1 || !board.stocks[index]?.held || !board.emergencySellsLeft) {
      throw new RequestError('PHASE_CLOSED')
    }
    busy = true
    try {
      return await sellImmediately(game, companies[index].code)
    } finally {
      busy = false
      // 응답 중에도 다음 주봉이 올 수 있다. 서버의 공개 주차와 장부를 한 번에 다시 맞춘다.
      recover()
    }
  }
  function chat(text:string) {
    return multi && !stopped && !restoring && !!channel?.chat(text)
  }
  return {stop, trade, play:()=>game && canSubmit() ? submit(game) : undefined, changeSpeed, chat, emergencySell}
}
