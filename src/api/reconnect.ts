// 한 구독에는 재연결 예약을 하나만 둔다. 재시도 횟수와 간격은 각 화면이 결정한다.
export function reconnectTimer() {
  let timer: number | undefined
  function cancel() {
    window.clearTimeout(timer)
    timer = undefined
  }
  function schedule(delay: number, connect: () => void) {
    cancel()
    timer = window.setTimeout(() => {
      timer = undefined
      connect()
    }, delay)
  }
  return {schedule, cancel}
}
