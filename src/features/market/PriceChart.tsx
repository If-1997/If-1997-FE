import { useRef, useState } from 'react'
import type { Bar } from '../game/types'
import { useMarketText } from '../../hooks/useMarketText'
import { panRange, visibleRange, zoomRange, type ChartRange } from './chartRange'
import { money } from '../../utils/format'

type Props = { bars: Bar[], candles: boolean, mini?: 'row' | 'tile', range?: ChartRange, onRange?: (range:ChartRange) => void, averages?: boolean }

export default function PriceChart({ bars: history, candles, mini, range = {weeks:52}, onRange, averages = false }: Props) {
  const t = useMarketText()
  const [cursor, setCursor] = useState<number | null>(null)
  const drag = useRef<{x:number, start:number, count:number} | null>(null)
  const {start, count} = visibleRange(history.length, range)
  const bars = history.slice(start, start + count)
  if (!bars.length) return <span className="market-empty">{t('첫 주봉 대기 중')}</span>

  const w = mini === 'tile' ? 276 : mini ? 188 : 820
  const h = mini === 'tile' ? 58 : mini ? 28 : 174
  const step = w / bars.length
  const last = bars[bars.length - 1]
  const high = Math.max(...bars.map(b => candles ? b.high : b.close))
  const low = Math.min(...bars.map(b => candles ? b.low : b.close))
  // 공개된 종가만 사용한다. 축소해도 구간 시작 직전의 주봉을 포함한다.
  const lines = averages ? [5,20].map(n => ({
    n, values: bars.map((_, i) => {
      const end = start + i + 1
      if (end < n) return null
      return Math.round(history.slice(end-n,end).reduce((sum,b) => sum + b.close,0) / n)
    }),
  })) : []
  const levels = lines.flatMap(line => line.values.filter(v => v !== null))
  const bottom = Math.min(low,...levels)
  const top = Math.max(high,...levels)
  const interval = Math.max(1, Math.ceil((top - bottom) / 4))
  const unit = 10 ** Math.floor(Math.log10(interval))
  const tick = Math.ceil(interval / unit) * unit
  const min = mini ? bottom - interval * 0.1 : Math.max(0,Math.floor(bottom / unit) * unit - tick)
  const max = mini ? top + interval * 0.1 : Math.ceil(top / unit) * unit + tick
  const x = (i: number) => step * (i + 0.5)
  const y = (price: number) => h * (max - price) / (max - min)
  const points = bars.map((b, i) => x(i) + ',' + y(b.close)).join(' ')
  const index = Math.min(cursor ?? bars.length - 1, bars.length - 1)
  const current = bars[index]
  const body = Math.min(step * 0.65, mini ? 4 : 22)
  const years = bars.flatMap((bar, i) => i === 0 || bar.turn !== bars[i-1].turn ? [i] : [])
  const longRange = bars.length > 52
  const extremes = [
    { value: high, i: bars.findIndex(b => (candles ? b.high : b.close) === high), top: true },
    { value: low, i: bars.findIndex(b => (candles ? b.low : b.close) === low), top: false },
  ]
  return (
    <div className={mini ? 'market-mini' : 'market-chart'}>
      {!mini && <div className="market-ohlc">
        <span>{1996 + current.turn}{t('년')} {current.week}{t('주')}</span>
        <span>{t('시')} {money(current.open)}</span>
        <span className="gain">{t('고')} {money(current.high)}</span>
        <span className="loss">{t('저')} {money(current.low)}</span>
        <span>{t('종')} {money(current.close)}</span>
      </div>}
      <svg viewBox={mini ? '0 0 ' + w + ' ' + h : '-8 -5 936 210'} aria-label={candles ? t('주봉 차트') : t('주간 종가 차트')}
        role="img">
        {!mini && years.slice(1).map(i => <path key={i} className="market-year"
          d={'M'+step*i+' 0v'+h} />)}
        {!mini && longRange && years.map((i,k) => {
          const width = ((years[k+1] ?? count)-i) * step
          return width >= 48 && <text key={i} x={step*i+width/2} y={h+23} textAnchor="middle">{1996+bars[i].turn}</text>
        })}
        {!mini && [0, 1, 2, 3, 4].map(k => {
          const pos = Math.round(k * (bars.length - 1) / 4)
          const price = Math.round(max - (max-min) * k / 4)
          return <g key={k}>
            <path className="market-grid" d={`M0 ${k * h / 4}h${w} M${x(pos)} 0v${h}`} />
            {Math.abs(y(price)-y(last.close)) > 23 &&
              <text x={w+52} y={k*h/4+6} textAnchor="middle">{money(price)}</text>}
            {!longRange && bars.length >= 5 && <text x={x(pos)} y={h + 23} textAnchor={k === 0 ? 'start' : k === 4 ? 'end' : 'middle'}>
              {years.length > 1 && (1996 + bars[pos].turn) + ' · '}{bars[pos].week}{t('주')}
            </text>}
          </g>
        })}
        <path d={`M0 ${y(last.close)}H${w}`} className="market-guide" />
        {candles ? bars.map((b, i) => <g key={i} className={b.close > b.open ? 'gain' : b.close < b.open ? 'loss' : ''}>
          <path d={`M${x(i)} ${y(b.high)}V${y(b.low)}`} stroke="currentColor" strokeWidth={mini ? 1 : 1.6} />
          <rect x={x(i)-body/2} y={y(Math.max(b.open,b.close))} width={body}
            height={Math.max(1,Math.abs(y(b.open)-y(b.close)))} fill="currentColor" />
        </g>) : <>
          <polyline points={points} stroke="currentColor" strokeLinejoin="round" strokeWidth={mini ? 2 : 3.5} fill="none" />
          <rect x={x(bars.length - 1)-3} y={y(last.close)-3} width="6" height="6" fill="currentColor" />
        </>}
        {!mini && <>
          <circle key={last.turn + '-' + last.week} className="market-tick" cx={x(bars.length-1)}
            cy={y(last.close)} r="4" fill="none" stroke="currentColor" strokeWidth="1.6" />
          {lines.map(({n,values}) => <polyline key={n} fill="none" stroke={`var(--ma${n})`} strokeWidth="2.2"
            points={values.map((v,i) => v === null ? '' : x(i)+','+y(v)).join(' ')} />)}
          {extremes.map(({value, i, top}) =>
            <text key={String(top)} x={Math.max(58, Math.min(w - 58, x(i)))} y={y(value) + (top ? -10 : 22)}
              textAnchor="middle" className={top ? 'gain' : 'loss'}>{top ? t('최고') : t('최저')} {money(value)}</text>
          )}
          <g transform={`translate(${w + 5},${y(last.close)})`}>
            <rect width="95" y="-14" height="28" fill="var(--ink)" />
            <text x="47" y="6" textAnchor="middle" style={{fill:'var(--paper)'}}>{money(last.close)}</text>
          </g>
          {cursor !== null && <>
            <path d={`M${x(index)} 0V${h} M0 ${y(current.close)}H${w}`} stroke="currentColor" strokeDasharray="5 4" />
            <circle cx={x(index)} cy={y(current.close)} r="4" fill="currentColor" />
          </>}
          <rect width={w} height={h} fill="transparent" className="market-plot"
            onWheel={e => {
              if (e.ctrlKey || e.metaKey || !e.deltaY) return
              const box = e.currentTarget.getBoundingClientRect()
              onRange?.(zoomRange(history.length, range, (e.clientX-box.left)/box.width, e.deltaY < 0))
              setCursor(null)
            }}
            onPointerDown={e => {
              if (e.button !== 0 || count === history.length) return
              e.currentTarget.setPointerCapture(e.pointerId)
              drag.current = {x:e.clientX, start, count}
            }}
            onPointerMove={e => {
              const box = e.currentTarget.getBoundingClientRect()
              const from = drag.current
              if (from) {
                const delta = (from.x - e.clientX) * from.count / box.width
                onRange?.(panRange(history.length, from.count, from.start + delta))
              }
              setCursor(Math.max(0, Math.floor((e.clientX - box.left) * count / box.width)))
            }}
            onLostPointerCapture={() => { drag.current = null; setCursor(null) }}
            onPointerLeave={() => setCursor(null)}>
            <title>{t('휠로 확대·축소, 드래그로 이동')}</title>
          </rect>
        </>}
      </svg>
      {averages && <div className="market-average-lines">
        {lines.map(({n,values}) => <span key={n}>{n}{t('주 평균')} {values[index] === null ? '–' : money(values[index])}</span>)}
      </div>}
    </div>
  )
}
