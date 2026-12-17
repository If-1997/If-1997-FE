// 한 브라우저의 혼자 하기와 함께 하기는 서로 다른 판을 이어 할 수 있다.
export function assetMilestone(seat?: number) {
  const key = 'if97-100m:' + (seat ?? 'solo')
  let reachedGame: string | undefined
  return {
    reached(gameId: string | undefined, total: number) {
      if (!gameId || !Number.isSafeInteger(total) || total < 100_000_000 || reachedGame === gameId) return false
      reachedGame = gameId
      try {
        return localStorage.getItem(key) !== gameId
      } catch { return true }
    },
    // 대기 중에 화면을 떠나면 다시 접속했을 때 축하를 볼 수 있다.
    markShown() {
      if (!reachedGame) return
      try {
        localStorage.setItem(key, reachedGame)
      } catch { /* 저장소가 차단돼도 현재 판에서는 한 번만 표시한다. */ }
    },
  }
}
