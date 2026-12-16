import { api } from '../../api/client.ts'
import type { Order } from '../game/types'

export function placeOrder(gameId: string, companyCode: string, side: Order['side'], quantity: number) {
  return api<{fee: number}>('games/' + gameId + '/orders', {
    clientOrderId: crypto.randomUUID(), companyCode, side: side.toUpperCase(), quantity,
  })
}

export function sellImmediately(gameId: string, companyCode: string) {
  return api<{price: number, fee: number}>('games/' + gameId + '/emergency-sell', {
    clientOrderId: crypto.randomUUID(), companyCode,
  })
}
