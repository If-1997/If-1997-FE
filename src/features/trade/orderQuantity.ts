import type { Order, Stock } from '../game/types'

const maxOrder = 2_147_483_647 // OrderController의 수량 상한
const divisor = 1000n

// 주문 입력을 돕는 예상치다. 체결 여부와 잔고는 서버 응답으로만 갱신한다.
export function orderLimit(side: Order['side'], cash: number, { price, held, defaulted }: Pick<Stock, 'price' | 'held' | 'defaulted'>) {
  if (defaulted || !Number.isSafeInteger(price) || price <= 0) return 0
  if (side === 'sell') return Number.isSafeInteger(held) ? Math.max(0, Math.min(held, maxOrder)) : 0
  if (!Number.isSafeInteger(cash) || cash <= 0) return 0
  // 원 단위 현금에 대해 원금 + ceil(원금/1000) <= 현금 ⇔ 원금 × 1001 <= 현금 × 1000
  return Math.min(maxOrder, Number(BigInt(cash) * divisor / (BigInt(price) * (divisor + 1n))))
}

export function orderEstimate(side: Order['side'], price: number, quantity: number) {
  const amount = BigInt(price) * BigInt(quantity)
  const fee = (amount + divisor - 1n) / divisor
  return { fee, total: side === 'buy' ? amount + fee : amount - fee }
}
