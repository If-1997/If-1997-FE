import { useState } from 'react'
import { useMenuSettings } from '../../hooks/useMenuSettings'
import { useMarketText } from '../../hooks/useMarketText'
import { money } from '../../utils/format'
import type { Board, Order } from '../game/types'
import { orderEstimate, orderLimit } from './orderQuantity'

type Props = {
  board: Board
  index: number
  side: Order['side']
  onTrade: (order: Order) => boolean
  sound: () => void
}

export default function OrderForm({ board, index, side, onTrade, sound }: Props) {
  const english = useMenuSettings(state => state.english)
  const t = useMarketText()
  const stock = board.stocks[index]
  const buy = side === 'buy'
  const shares = english ? ' sh' : '주'
  const max = orderLimit(side, board.cash, stock)
  const [input, setInput] = useState(max ? '1' : '')
  const [sent, setSent] = useState(false)
  const quantity = Number(input)
  const pending = board.syncing || board.orderResult === 'pending'
  const valid = Number.isInteger(quantity) && quantity >= 1 && quantity <= max
  const estimate = valid ? orderEstimate(side, stock.price, quantity) : null
  const warning = !max ? t(buy ? '주문 가능 현금이 부족합니다.' : '보유 수량이 부족합니다.')
    : !valid ? (english ? 'Enter 1–' + money(max) + ' shares.' : '1주부터 ' + money(max) + '주까지 입력해 주세요.') : ''

  function edit(value: string) {
    setSent(false)
    setInput(value)
  }
  function choose(value: number) {
    sound()
    edit(String(value))
  }

  return <>
    <div>{t('거래가')}<span className="market-quote">{money(stock.price)}{t('원')}</span></div>
    <div>{t('현금')}<span className="market-cash">{money(board.cash)}{t('원')}</span></div>
    <div>{t('보유 수량')}<span className="market-held">{money(stock.held)}{shares}</span></div>
    <form className="order-form" data-side={side} onSubmit={event => {
      event.preventDefault()
      if (!valid || sent || pending) return
      if (!onTrade({index, quantity, side})) return
      sound()
      setSent(true)
    }}>
      <div>
        <label htmlFor="order-quantity">{t('주문 수량')}</label>
        <span className="order-step">
          <button type="button" disabled={pending || !max || quantity <= 1} aria-label={t('1주 빼기')}
            onClick={() => choose(Math.min(max, Math.ceil(quantity) - 1))}>−</button>
          <input id="order-quantity" type="number" inputMode="numeric" min={1} max={max} step={1} autoComplete="off" required
            value={max ? input : ''} disabled={pending || !max} aria-invalid={!valid && !sent} aria-describedby="order-status"
            onFocus={event => event.currentTarget.select()} onChange={event => edit(event.target.value)} />
          <button type="button" disabled={pending || quantity >= max} aria-label={t('1주 더하기')}
            onClick={() => choose(Math.max(1, Math.floor(quantity) + 1))}>+</button>
        </span>
        <span>{t(buy ? '매수 가능' : '매도 가능')} <b>{money(max)}{shares}</b></span>
      </div>
      <fieldset disabled={!max || pending} aria-label={t('수량 선택')}>
        <button type="button" onClick={() => choose(1)}>{t('최소')} 1{shares}</button>
        {[25,50,75].map(percent => {
          const value = Math.floor(max * percent / 100)
          return <button type="button" key={percent} disabled={!value}
            onClick={() => choose(value)}>{percent}%</button>
        })}
        <button type="button" onClick={() => choose(max)}>{t('최대')}</button>
      </fieldset>
      <div>
        <span id="order-status" role="status">
          {board.syncing ? (english ? 'Syncing…' : '거래 정보 확인 중…') : sent ? t(board.message) : warning || (estimate && <>
            <small>{t('예상 수수료')} (0.1%) {estimate.fee.toLocaleString('ko-KR')}{t('원')}</small>
            {t(buy ? '예상 결제액' : '예상 수령액')} <b>{estimate.total.toLocaleString('ko-KR')}{t('원')}</b>
          </>)}
        </span>
        <button className="market-go" disabled={!valid || sent || pending}>
          {t(buy ? '매수 확인' : '매도 확인')}
        </button>
      </div>
    </form>
  </>
}
