import { api, RequestError } from '../../api/client.ts'
import type { Identity } from '../auth/authApi.ts'
import type { Bar, ChatLine, NewsArticle, Participant, Standings } from './types'

export type Portfolio = {totalAsset:number, valuation:number, cash:number, holdings:Record<string,number>, emergencySellsLeft?:number}
export type News = {turn:number, news:NewsArticle[], startPrices:Record<string,number>}
export type Phase = {phase:'NEWS'|'TRADING'|'PLAYBACK', turn:number, endsAt:number|null}
export type Candle = {turn:number, week:number, companies:Record<string, Omit<Bar,'turn'|'week'>>}
type Snapshot = {
  room: {mode: Identity['mode'], participants:Participant[], hostSeat:number, status:string}
  chat?: ChatLine[] | null
  loop: {speed:1|2, readySeats:number[], turn:number, phase:Phase['phase'], phaseEndsAt:number|null}
  market: {news:News[], myRumors:{turn:number,text:string}[], revealedCandles:Candle[], defaultedCompanies?:string[]}
  ranking?: Standings | null
  ledger: Portfolio
  seq: number
  serverTime: number
}

export async function gameState(gameId: string, mode: Identity['mode'] = 'SINGLE') {
  const state = await api<Snapshot>('games/'+gameId+'/state')
  if (state.room?.mode !== mode || !state.loop || !state.ledger ||
      !state.market?.news.some(item => item.turn === state.loop.turn) || !Number.isInteger(state.seq)) {
    throw new RequestError('INCOMPLETE_STATE')
  }
  return state
}

export function getPortfolio(gameId: string) {
  return api<Portfolio>('games/' + gameId + '/portfolio')
}

export function setReady(gameId: string, turn: number, ready: boolean) {
  return api<void>('games/' + gameId + '/ready', { requestId: crypto.randomUUID(), turn, ready })
}

export function setSpeed(gameId: string, speed: 1 | 2) {
  return api<void>('games/' + gameId + '/speed', { requestId: crypto.randomUUID(), speed })
}

export function gameError(error: unknown) {
  if (error instanceof RequestError) {
    switch (error.message) {
      case 'LOGIN_CAPACITY':
      case 'LOGIN_RATE_LIMITED': return '잠시 후 다시 시도해 주세요.'
      case 'PLAYBACK_FAILED': return '주봉 처리 오류로 게임이 중단되었습니다.'
      case 'GAME_START_FAILED': return '게임을 준비하지 못했습니다. 다시 시작해 주세요.'
      case 'IDENTITY_CHANGED': return '접속 정보가 바뀌었습니다. 다시 입장해 주세요.'
      case 'UNAUTHENTICATED': return '로그인 정보가 만료되었습니다.'
      case 'GAME_NOT_FOUND':
      case 'ROOM_NOT_FOUND':
      case 'ROOM_CLOSED': return '게임이 종료되었습니다.'
      case 'INCOMPLETE_STATE': return '게임 정보를 불러올 수 없습니다.'
      case 'ALREADY_IN_ROOM': return '이미 참여 중인 방이 있습니다.'
    }
  }
  return '전산망에 연결할 수 없습니다.'
}
