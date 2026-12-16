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
