export type Bar = {
  turn: number
  week: number
  open: number
  high: number
  low: number
  close: number
}

export type Stock = {
  code?: string
  name: string
  held: number
  sector: string
  debt: string
  exports: string
  price: number
  change: string
  bars: Bar[]
}

export type Participant = {seat:number, nickname:string, connected:boolean, guest?:boolean}
export type ChatLine = {seat:number, nickname:string, text:string, sentAt:number}
export type Standings = {turn:number, rankings:{seat:number, asset:number, rank:number}[]}
export type Table = {
  participants: Participant[]
  hostSeat: number
  readySeats: number[]
  messages: ChatLine[]
  chatError?: string
  standings?: Standings
  reconnecting?: boolean
}

export type Board = {
  syncing?: boolean
  stocks: Stock[]
  turn: number
  phase: 'NEWS' | 'TRADING' | 'PLAYBACK' | 'FINISHED'
  week: number
  seconds: number | null
  speed?: 1 | 2
  changingSpeed?: boolean
  speedError?: string
  ready?: boolean
  seat?: number
  table?: Table
  emergencySellsLeft?: number
  total: number
  cash: number
  valuation: number
  headlines: string[]
  rumor: string
  message: string
  finishedGame?: { gameId: string, asset?: number, rank?: number }
  orderResult?: 'pending' | 'filled' | 'unconfirmed'
}

export type Order = {index: number, side: 'buy' | 'sell', quantity: number}

// 배경은 공개된 주차에만 맞춘다. 다음 턴의 매매 시간은 다시 낮이다.
export function marketScene({phase, week}: Pick<Board, 'phase' | 'week'>) {
  if (phase === 'FINISHED') return 'night'
  if (phase !== 'PLAYBACK' || week < 18) return 'river'
  return week < 36 ? 'sunset' : 'night'
}

export const money = (n: number) => n.toLocaleString('ko-KR')
export const direction = (change: string) => change.startsWith('+') ? 'gain' : change.startsWith('-') ? 'loss' : ''

// 기획 의도 §6과 서버 LedgerPhaseListener.STARTING_CASH의 공통 시작 금액.
export const startingCash = 10_000_000

// 서버가 확정한 총자산을 시작 금액 대비 백분율로 표시한다. 0.01% 단위로 반올림하되
// 소액 수수료가 0.00%로 사라지는 경우에만 원 단위까지 보여 준다.
export function assetReturn(total: number) {
  if (!Number.isSafeInteger(total)) return '–'
  const base = BigInt(startingCash)
  const delta = BigInt(total) - base
  if (delta === 0n) return '0.00%'
  const sign = delta > 0n ? '+' : '-'
  const amount = delta > 0n ? delta : -delta
  const hundredths = (amount * 10_000n + base / 2n) / base
  if (hundredths === 0n) {
    const fraction = (amount * 10_000_000n / base).toString().padStart(5, '0').replace(/0+$/, '')
    return sign + '0.' + fraction + '%'
  }
  return sign + hundredths / 100n + '.' + String(hundredths % 100n).padStart(2, '0') + '%'
}
