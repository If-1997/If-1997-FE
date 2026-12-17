import type { FinalRanking } from './results.ts'

// 서버의 밀집 순위를 그대로 쓴다. 공동 수상자는 시상대를 공유하고 명단에는 각각 남는다.
export function awardsFor(standings: FinalRanking[]) {
  const steps = [2, 1, 3].map(rank => standings.filter(row => row.rank === rank))
    .filter(group => group.length > 0)
  const rows = standings.filter(row => !steps.some(group => group.length === 1 && group[0] === row))
  return { steps, rows }
}
