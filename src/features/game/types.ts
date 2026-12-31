import type { gameResults } from '../records/results.ts'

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
  defaulted?: boolean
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
  readySeats: number[]
  messages: ChatLine[]
  chatError?: string
  standings?: Standings
  reconnecting?: boolean
}

export type NewsArticle = { headline: string, body?: string }

export type Board = {
  gameId?: string
  syncing?: boolean
  stocks: Stock[]
  newlyDefaulted?: string[]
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
  articles: NewsArticle[]
  rumor: string
  message: string
  finishedGame?: { gameId: string, asset?: number, rank?: number, result?: ReturnType<typeof gameResults> }
  orderResult?: 'pending' | 'filled' | 'unconfirmed'
}

export type Order = {index: number, side: 'buy' | 'sell', quantity: number}
