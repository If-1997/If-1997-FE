import { useState } from 'react'
import { useMenuSettings } from '../../hooks/useMenuSettings'
import { money } from '../../utils/format'
import type { Board } from '../game/types'
import { RequestError } from '../../api/client'
import CompanyMark from '../../components/CompanyMark'

export type SellHolding = (index:number) => Promise<{price:number, fee:number}>

const errors:Record<string,[string,string]> = {
  COMPANY_DEFAULTED:['부도난 종목입니다.', 'This company has defaulted.'],
  NO_EMERGENCY_SELL_LEFT:['긴급 매도를 모두 사용했어요.', 'No panic sells left.'],
  INSUFFICIENT_SHARES:['보유 주식이 없습니다.', 'No shares left.'],
  PHASE_CLOSED:['지금은 매도할 수 없어요.', 'Selling is unavailable.'],
}

export default function EmergencySale({board,sell}:{board:Board,sell:SellHolding}) {
  const en = useMenuSettings(s=>s.english)
  const [index, select] = useState<number>()
  const [pending, wait] = useState(false)
  const [notice, report] = useState('')
  const selected = index === undefined ? undefined : board.stocks[index]
  async function confirm() {
    if (index === undefined || !selected?.held || selected.defaulted || pending) return
    wait(true)
    try {
      const {price,fee} = await sell(index)
      report(selected.name + (en ? ' sold at ' + money(price) + ' · Fee ' + money(fee)
        : ' ' + money(price) + '원에 전량 매도 · 수수료 ' + money(fee)+'원'))
    } catch (error) {
      const code = error instanceof RequestError ? error.message : ''
      report(errors[code]?.[en ? 1 : 0] ?? (en ? 'Check holdings before retrying.' : '다시 주문하기 전에 보유 수량을 확인해 주세요.'))
    } finally {
      wait(false)
      select(undefined)
    }
  }
  return <section className="emergency-sale">
    <p>{en ? 'Sell all shares of one stock at the latest published close when the server receives your order.'
      : '서버에 주문이 도착한 시점의 최근 주봉 종가로 한 종목을 전량 매도합니다.'}</p>
    <div><span>{en ? 'Sells left' : '남은 횟수'} {board.emergencySellsLeft}</span>
      <span>{en ? 'Week ' + board.week : board.week+'주차'}</span></div>
    {notice && <p role="status">{notice}</p>}
    <section className="market-holdings">
      {board.stocks.map((s,i) => s.held > 0 && <button key={s.name} aria-pressed={i===index}
        disabled={pending || s.defaulted || !s.price || !board.emergencySellsLeft} onClick={() => { select(i); report('') }}>
        <span className="market-company"><CompanyMark name={s.name} />{s.name}{s.defaulted && (en ? ' · Delisted' : ' · 상장폐지')}</span>
        <span>{money(s.held)}{en ? ' sh' : '주'}</span>
      </button>)}
    </section>
    {selected && !selected.defaulted && <div>
      <span>{selected.name} · {money(selected.price)}{en ? ' KRW' : '원'}</span>
      <button className="market-go" disabled={pending || board.syncing || !selected.held || !selected.price}
        onClick={confirm}>{pending ? '...' : en ? 'Sell all' : '전량 매도 확인'}</button>
    </div>}
  </section>
}
