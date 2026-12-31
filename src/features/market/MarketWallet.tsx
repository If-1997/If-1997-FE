import CompanyMark from '../../components/CompanyMark'
import { useMarketText } from '../../hooks/useMarketText'
import { assetReturn, direction, money } from '../../utils/format'
import type { Board } from '../game/types'

type Props = {board: Board, onStock: (index: number) => void, english: boolean}

export default function MarketWallet({board, onStock, english}: Props) {
  const {total, cash, stocks, valuation} = board
  const t = useMarketText()
  const rate = assetReturn(total)
  const shares = english ? ' sh' : '주'
  const delisted = english ? 'Delisted' : '상장폐지'
  return <>
    <div>{t('총자산')}<span className="market-total">{money(total)}{t('원')}</span></div>
    <div>{t('시작 자산 대비 수익률')}<span className={direction(rate)}>{rate}</span></div>
    <div>{t('현금')}<span className="market-cash">{money(cash)}{t('원')}</span></div>
    <div>{t('보유 주식 평가액')}<span className="market-held">{money(valuation)}{t('원')}</span></div>
    <section className="market-holdings">
      {stocks.map((s,i) => s.held > 0 && <button key={s.name} onClick={() => onStock(i)}>
        <span className="market-company"><CompanyMark name={s.name} />{s.name}{s.defaulted && <span className="market-delisted">{delisted}</span>}</span>
        <span className="market-held">{money(s.held)}{shares} ▶</span>
      </button>)}
    </section>
  </>
}
