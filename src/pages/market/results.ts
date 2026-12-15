import { api, type Identity } from './soloApi.ts'
import { startingCash } from './model.ts'

export type Mode = NonNullable<Identity['mode']>
export type Outcome = 'SURVIVED' | 'BARELY' | 'BANKRUPT'
export type FinalRanking = { nickname: string, asset: number, rank: number, outcome: Outcome }
type GameResult = { gameId: string, rankings: FinalRanking[] }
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

export async function soloResult(gameId: string) {
  const result = await api<GameResult>('games/' + encodeURIComponent(gameId) + '/result')
  const player = result.rankings[0]
  if (result.gameId !== gameId || result.rankings.length !== 1 || !Number.isSafeInteger(player.asset) ||
      player.asset < 0 || !Number.isInteger(player.rank) || typeof player.nickname !== 'string' ||
      !Object.hasOwn(outcomes, player.outcome)) throw new Error('Invalid solo result')
  return player
}

// 손님은 현재 브라우저에서만 조회한다. 닉네임·쿠키·토큰은 저장하지 않는다.
function key(user: Identity, mode: Mode) {
  if (user.type !== 'GUEST' || !user.id) throw new Error('Guest identity required')
  return 'if1997-recent-v1:' + user.id + ':' + mode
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
