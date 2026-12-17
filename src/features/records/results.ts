import { api } from '../../api/client.ts'
import type { Identity } from '../auth/authApi.ts'
import { startingCash } from '../../utils/format.ts'

export type Mode = NonNullable<Identity['mode']>
export type Outcome = 'SURVIVED' | 'BARELY' | 'BANKRUPT'
export type FinalRanking = { seat?: number, nickname: string, asset: number, rank: number, outcome: Outcome }
export type Reveal = {
  scenario:{crisis:'WEAK'|'NORMAL'|'STRONG',recovery:'FAST'|'SLOW',boomSector:'EXPORT'|'INTERNET'|'DOMESTIC'}
  rumors:{turn:number,seat:number,companyCode:string,direction:'UP'|'DOWN',genuine:boolean}[]
}
type GameResult = { gameId: string, rankings: FinalRanking[] } & Partial<Reveal>
export type RecentGame = { gameId: string, asset: number, rank: number, outcome?: Outcome }
export type Stats = { plays: number, wins: number, bestAsset: number | null, recent: RecentGame[] }

const outcomes = {
  SURVIVED: ['생존', 'Survived'],
  BARELY: ['겨우 버팀', 'Barely survived'],
  BANKRUPT: ['파산', 'Bankrupt'],
}

export function outcomeLabel(outcome: Outcome, english: boolean) {
  return outcomes[outcome][english ? 1 : 0]
}

// 서버에서 확정한 최종 금액을 시작 자산 대비 부호 있는 원 단위로 표시한다.
export function signedProfit(asset: number) {
  const difference = BigInt(asset) - BigInt(startingCash)
  return (difference > 0n ? '+' : '') + difference.toLocaleString('ko-KR')
}

export async function gameResults(gameId: string, seat?: number) {
  const result = await api<GameResult>('games/' + encodeURIComponent(gameId) + '/result')
  const {rankings} = result
  const multi = seat !== undefined
  if (result.gameId !== gameId || !Array.isArray(rankings) ||
      (multi ? rankings.length < 2 || rankings.length > 10 : rankings.length !== 1) ||
      !rankings.every(row => Number.isSafeInteger(row.asset) && row.asset >= 0 &&
        Number.isInteger(row.rank) && row.rank >= 1 && row.rank <= rankings.length &&
        typeof row.nickname === 'string' && Object.hasOwn(outcomes,row.outcome) &&
        (!multi || (row.seat !== undefined && Number.isInteger(row.seat) && row.seat >= 0 && row.seat < 10))) ||
      new Set(rankings.map(row=>row.seat)).size !== rankings.length) throw new Error('Invalid game result')
  const player = multi ? rankings.find(row => row.seat === seat) : rankings[0]
  if (!player) throw new Error('Missing player result')
  if (multi && result.scenario && Array.isArray(result.rumors)) {
    const reveal:Reveal = {scenario:result.scenario,rumors:result.rumors.filter(r=>r.seat===seat)}
    return {player,rankings,reveal}
  }
  return {player,rankings}
}

export async function soloResult(gameId:string, seat?:number) {
  return (await gameResults(gameId, seat)).player
}

// 손님은 현재 브라우저에서만 조회한다. 닉네임·쿠키·토큰은 저장하지 않는다.
function key(user: Identity, mode: Mode) {
  if (user.type !== 'GUEST' || !user.id) throw new Error('Guest identity required')
  return 'if1997-recent-v2:' + user.id + ':' + mode
}

export function guestStats(user: Identity, mode: Mode): Stats {
  const stored = localStorage.getItem(key(user, mode))
  if (!stored) return { plays: 0, wins: 0, bestAsset: null, recent: [] }
  return validateStats(JSON.parse(stored))
}

export function validateStats(stats: Stats) {
  if (!Number.isSafeInteger(stats.plays) || !Number.isSafeInteger(stats.wins) ||
      (stats.bestAsset !== null && !Number.isSafeInteger(stats.bestAsset)) || !Array.isArray(stats.recent) ||
      !stats.recent.every(game => Number.isSafeInteger(game.asset) && Number.isInteger(game.rank) &&
        (!game.outcome || Object.hasOwn(outcomes, game.outcome)))) throw new Error('Invalid history')
  return stats
}

export function saveGuestGame(user: Identity, mode: Mode, game: RecentGame) {
  if (user.type !== 'GUEST' || !user.id) return
  try {
    const stats = guestStats(user, mode)
    const existing = stats.recent.find(item => item.gameId === game.gameId)
    if (existing) {
      if (!game.outcome || existing.outcome) return
      Object.assign(existing, game)
    } else {
      stats.plays++
      if (game.rank === 1) stats.wins++
      stats.recent = [game, ...stats.recent].slice(0, 10)
    }
    stats.bestAsset = Math.max(stats.bestAsset ?? 0, game.asset)
    localStorage.setItem(key(user, mode), JSON.stringify(stats))
  } catch {
    // 저장 공간이 차단된 경우에도 장 마감 화면과 다시 하기는 동작한다.
    return false
  }
  return true
}

type MemberRecord = {
  gameId: string, finishedAt: number, finalAsset: number, profit: number,
  returnRate: number, rank: number | null, outcome: Outcome
}
type MemberStats = {
  mode: Mode, page: number, size: number, totalPages: number, plays: number,
  bestAsset: number | null, averageReturn: number | null, wins: number | null,
  winRate: number | null, records: MemberRecord[]
}
export const pageSize = 5

export async function memberStats(mode: Mode, page: number) {
  const data = await api<MemberStats>('me/stats?mode=' + mode + '&page=' + page + '&size=' + pageSize)
  if (data.mode !== mode || data.page !== page || data.size !== pageSize ||
      !Number.isSafeInteger(data.totalPages) || !Number.isSafeInteger(data.plays) ||
      (data.plays && (!Number.isSafeInteger(data.bestAsset) || !Number.isFinite(data.averageReturn))) ||
      (mode === 'MULTI' && (!Number.isSafeInteger(data.wins) || (data.plays && !Number.isFinite(data.winRate)))) ||
      !Array.isArray(data.records) || !data.records.every(row =>
        Number.isSafeInteger(row.finishedAt) && Number.isSafeInteger(row.finalAsset) &&
        Number.isSafeInteger(row.profit) && Number.isFinite(row.returnRate) &&
        (mode === 'SINGLE' || Number.isInteger(row.rank)) && Object.hasOwn(outcomes, row.outcome))) {
    throw new Error('Invalid member history')
  }
  return data
}

export function formatRate(rate: number | null) {
  return rate == null ? '–' : (rate > 0 ? '+' : '') + rate.toFixed(2) + '%'
}
