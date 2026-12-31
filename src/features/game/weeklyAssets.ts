import type { Portfolio } from './gameApi.ts'
import type { Board } from './types.ts'

export type WeeklyAssets = Pick<Portfolio, 'valuation' | 'totalAsset'> & {turn:number, week:number}

// 개인 자산은 해당 주봉을 공개한 뒤에만 반영한다. 최종 순위가 확정되면 그 금액을 보존한다.
export function weeklyAssets(board: Board) {
  let valuedWeek = 0
  const upcoming = new Map<number, WeeklyAssets>()

  function receive(value: WeeklyAssets, rankedTurn?: number) {
    if (value.turn !== board.turn || board.phase !== 'PLAYBACK' ||
        !Number.isInteger(value.week) || value.week < 1 || value.week < board.week || value.week > 52 ||
        !Number.isSafeInteger(value.valuation) || !Number.isSafeInteger(value.totalAsset)) return
    if (value.week > board.week) {
      upcoming.set(value.week, value)
      return
    }
    valuedWeek = value.week
    board.valuation = value.valuation
    if (rankedTurn !== value.turn) board.total = value.totalAsset
  }

  function reveal(week: number, rankedTurn?: number) {
    const value = upcoming.get(week)
    if (value) {
      upcoming.delete(week)
      receive(value, rankedTurn)
    }
  }

  function reset(week = 0) {
    upcoming.clear()
    valuedWeek = week
  }

  return {receive, reveal, reset, waiting: () => board.week > valuedWeek || upcoming.size > 0}
}
