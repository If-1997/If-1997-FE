import type { Bar, ChatLine, Participant, Standings } from './model'

export type Identity = {
  type: 'GUEST' | 'USER'
  id: string
  nickname: string
  roomId: string | null
  gameId: string | null
  mode: 'SINGLE' | 'MULTI' | null
}
export type Portfolio = {totalAsset:number, valuation:number, cash:number, holdings:Record<string,number>, emergencySellsLeft?:number}
export type News = {turn:number, news:{headline:string}[], startPrices:Record<string,number>}
export type Phase = {phase:'NEWS'|'TRADING'|'PLAYBACK', turn:number, endsAt:number|null}
export type Candle = {turn:number, week:number, companies:Record<string, Omit<Bar,'turn'|'week'>>}
type Snapshot = {
  room: {mode: Identity['mode'], participants:Participant[], hostSeat:number, status:string}
  chat?: ChatLine[] | null
  loop: {speed:1|2, readySeats:number[], turn:number, phase:Phase['phase'], phaseEndsAt:number|null}
  market: {news:News[], myRumors:{turn:number,text:string}[], revealedCandles:Candle[]}
  ranking?: Standings | null
  ledger: Portfolio
  seq: number
  serverTime: number
}

export class RequestError extends Error {}

export async function api<T>(path:string, body?:object, method:'GET'|'POST'|'PATCH' = body ? 'POST' : 'GET'):Promise<T> {
  const response = await fetch('/api/'+path, {
    method,
    cache: path === 'me' || path.startsWith('me/') || path.startsWith('auth/') ? 'no-store' : 'default',
    headers: body ? {'Content-Type':'application/json'} : {},
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
  })
  if (!response.ok) {
    const detail = await response.json().catch(() => null)
    throw new RequestError(response.status === 401 ? 'UNAUTHENTICATED' : detail?.code ?? 'REQUEST_FAILED')
  }
  return response.status === 204 ? undefined as T : response.json()
}

// 기존 쿠키가 있으면 /auth/guest는 입력한 이름을 무시한다.
// 방을 떠난 손님이 새 판을 시작할 때만 새 손님으로 전환한다.
export async function guestForNewGame(user: Identity, nickname: string) {
  if (!nickname || user.nickname.normalize('NFC') === nickname || user.type !== 'GUEST' ||
      user.roomId || user.gameId || user.mode) return user
  await api('auth/logout', {})
  const guest = await api<Identity>('auth/guest', { nickname })
  if (guest.nickname !== nickname || guest.roomId || guest.gameId || guest.type !== 'GUEST') {
    throw new RequestError('IDENTITY_CHANGED')
  }
  return guest
}

export async function leaveLobby(player: Identity, roomId: string) {
  async function membership() {
    const current = await api<Identity>('me')
    if (current.id !== player.id || current.type !== player.type) throw new RequestError('IDENTITY_CHANGED')
    return current
  }
  const before = await membership()
  if (before.mode !== 'MULTI' || before.roomId !== roomId || before.gameId) return before

  // 게임이 시작되면 /leave가 204여도 자리가 유지된다. 응답 유실 때도 배정 상태로 판단한다.
  try {
    await api('rooms/'+roomId+'/leave', {})
  } catch (error) {
    if (error instanceof RequestError && error.message === 'UNAUTHENTICATED') throw error
  }
  const after = await membership()
  if (after.mode === 'MULTI' && after.roomId === roomId && !after.gameId) throw new RequestError('LEAVE_FAILED')
  return after
}

export async function soloState(gameId: string, mode: Identity['mode'] = 'SINGLE') {
  const state = await api<Snapshot>('games/'+gameId+'/state')
  if (state.room?.mode !== mode || !state.loop || !state.ledger ||
      !state.market?.news.some(item => item.turn === state.loop.turn) || !Number.isInteger(state.seq)) {
    throw new RequestError('INCOMPLETE_STATE')
  }
  return state
}

export function soloError(error: unknown) {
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
