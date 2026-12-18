import { useEffect, useRef, useState } from 'react'
import riverWalk from '../../assets/audio/river-walk.m4a?url'
import useMenuMusic, { MusicContext } from '../../hooks/useMenuMusic'
import { useMenuSettings } from '../../hooks/useMenuSettings'
import SettingsPanel from '../settings/SettingsPanel'
import { useMarketText } from '../../hooks/useMarketText'
import { useEscape } from '../../hooks/useFullscreen'
import GameLogo from '../../components/GameLogo'
import { useMenuSound } from '../../hooks/useMenuSound'
import CompanyMark from '../../components/CompanyMark'
import type { ChartRange } from './chartRange'
import PriceChart from './PriceChart'
import OrderForm from '../trade/OrderForm'
import TradingRoom from './TradingRoom'
import EmergencySale, { type SellHolding } from '../trade/EmergencySale'
import { orderLimit } from '../trade/orderQuantity'
import { assetReturn, direction, money } from '../../utils/format'
import SeoulNight from '../../components/SeoulNight'
import type { Board, Order } from '../game/types'
import './MarketBoard.css'
import MilestoneBurst from './MilestoneBurst'
import { Newspaper, Pager } from './MarketBulletins'

// 배경은 공개된 주차에만 맞춘다. 다음 턴의 매매 시간은 다시 낮이다.
function marketScene({phase, week}: Pick<Board, 'phase' | 'week'>) {
  if (phase === 'FINISHED') return 'night'
  if (phase !== 'PLAYBACK' || week < 18) return 'river'
  return week < 36 ? 'sunset' : 'night'
}

type Props = {
  board: Board
  effect?: 'milestone' | 'bankrupt'
  restoringSolo?: boolean
  scene?: 'river' | 'sunset' | 'rail' | 'night'
  onExit?: () => void
  onTrade: (order: Order) => boolean
  onPlay: () => void
  onSpeed?: (speed:1|2) => void
  onChat?: (text:string) => boolean
  onEmergencySell?: SellHolding
}
const paths = {
  list: 'M1 4H4 M6 4H19 M1 10H4 M6 10H19 M1 16H4 M6 16H19',
  grid: 'M2 2h3v3H2z M9 2h3v3H9z M16 2h3v3h-3z M2 9h3v3H2z M9 9h3v3H9z M16 9h3v3h-3z M2 16h3v3H2z M9 16h3v3H9z M16 16h3v3h-3z',
  news: 'M3 2H15V17H3Z M15 6H18V17H15 M5 5H12 M5 9H8V12H5Z M10 9H13 M10 12H13 M5 15H13',
  pager: 'M2 4H18V17H2Z M5 7H15V11H5Z M5 14H7 M9 14H11 M13 14H15 M14 4V1',
  wallet: 'M2 6H18V17H2Z M2 6L14 2V6 M18 10H12V13H18',
  settings: 'M8 1H12V3H14V2H16V4H18V6H17V8H19V12H17V14H18V16H16V18H14V17H12V19H8V17H6V18H4V16H2V14H3V12H1V8H3V6H2V4H4V2H6V3H8Z M8 7H12V8H13V12H12V13H8V12H7V8H8Z',
  clock: 'M6 2H14V4H16V6H18V14H16V16H14V18H6V16H4V14H2V6H4V4H6Z M10 5V11H14',
}
function Icon({ name }: { name: keyof typeof paths }) {
  return <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
    <path d={paths[name]} />
  </svg>
}
const titles = {news:'올해의 뉴스', pager:'삐삐 · 비밀 소문', wallet:'내 자산', buy:'매수', sell:'매도', emergency:'긴급 매도'}
type Panel = keyof typeof titles

export default function MarketBoard({board, effect, restoringSolo, scene = marketScene(board), onTrade, onPlay, onSpeed, onChat, onEmergencySell, onExit}: Props) {
  const {stocks, turn, seconds, cash, total, week, phase} = board
  const [index, select] = useState(0)
  const [detail, expand] = useState(false)
  const [candles, setCandles] = useState(false)
  const [range, setRange] = useState<ChartRange>({weeks:52})
  const [averages, setAverages] = useState(false)
  const [panel, open] = useState<Panel | null>(null)
  const [pagerRead, setPagerRead] = useState(0)
  // 명시적으로 이어 할 때는 다시 보여 주고, 같은 탭의 새로고침에서는 닫은 뉴스를 유지한다.
  const [readTurn, markRead] = useState(() => {
    if (!restoringSolo || !board.gameId) return 0
    try {
      return sessionStorage.getItem('if97-solo-news') === board.gameId + '/' + turn ? turn : 0
    } catch { return 0 }
  })
  const sound = useMenuSound()
  const music = useMenuMusic(riverWalk, effect === 'bankrupt')
  const english = useMenuSettings(state => state.english)
  const t = useMarketText()
  const rate = assetReturn(total)
  const rateLabel = t('시작 자산 대비 수익률')
  const shares = english ? ' sh' : '주'
  const settings = useRef<HTMLDialogElement>(null)
  const exitDialog = useRef<HTMLDialogElement>(null)
  const exitNotice = board.table && t('나가도 게임은 계속됩니다. 함께 하기에서 다시 들어올 수 있어요.')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const settingsLabel = english ? 'Settings' : '환경 설정'
  const grid = useMenuSettings(state => state.chartGrid)
  const overview = useRef<HTMLDivElement>(null)
  const modal = useRef<HTMLDialogElement>(null)
  const stock = stocks[index]
  const trading = phase === 'TRADING'
  const firstQuotes = stocks.every(s => !s.bars.length)
  const speed = board.speed ?? 1
  const sky = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // 배속을 바꿔도 자동차와 구름은 같은 위치에서 이어서 움직인다.
    for (const animation of sky.current?.getAnimations({subtree:true}) ?? []) {
      if (animation instanceof CSSAnimation) animation.updatePlaybackRate(speed)
    }
  }, [speed, scene])
  const [palette, setPalette] = useState(scene)
  useEffect(() => {
    if (scene === palette) return
    // 하늘이 절반 정도 어두워진 시점에 글자 명도를 전환한다.
    const nightSwitch = scene === 'night' || palette === 'night'
    const animate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const id = window.setTimeout(() => setPalette(scene), animate && nightSwitch ? 620 / speed : 0)
    return () => window.clearTimeout(id)
  }, [scene,palette,speed])
  // 혼자 하기는 서버가 뉴스 배포 직후 시간제한 없는 거래 단계로 넘어간다.
  const solo = board.seat === undefined
  const autoNews = !settingsOpen && readTurn !== turn && (solo ? trading : phase === 'NEWS')
  const ordering = panel === 'buy' || panel === 'sell'
  // 함께 하기에서 매매 시간이 끝나도 다음 턴에 지난 주문 창이 다시 열리지 않게 한다.
  if (ordering && (!trading || stock.defaulted)) open(null)
  if (panel === 'emergency' && phase !== 'PLAYBACK') open(null)
  // 지난 턴에 열어 둔 삐삐가 다음 턴의 소문을 자동으로 노출하지 않게 한다.
  if (autoNews && (panel === 'pager' || panel === 'news')) open(null)
  const active = phase === 'FINISHED' ? null : autoNews ? 'news' : panel
  const unread = !!board.rumor && pagerRead !== turn && !active && !settingsOpen && phase !== 'FINISHED'
  const notified = useRef(0)
  const count = stocks.length

  // 신문을 읽는 동안에는 알림음을 겹쳐 재생하지 않는다.
  useEffect(() => {
    if (!unread || notified.current === turn) return
    notified.current = turn
    sound('pager')
  }, [unread, turn, sound])

  useEffect(() => {
    const dialog = modal.current!
    if (!active) return dialog.close()
    dialog.showModal()
    dialog.querySelector<HTMLElement>(ordering ? '#order-quantity' : '[data-dismiss]')?.focus()
  }, [active, ordering])

  useEffect(() => {
    if (phase === 'FINISHED') {
      exitDialog.current?.close()
      settings.current?.close()
      return
    }
    const cues = { NEWS:'news', TRADING:'trading', PLAYBACK:'playback' } as const
    const frame = requestAnimationFrame(() => sound(cues[phase]))
    return () => cancelAnimationFrame(frame)
  }, [phase, sound])

  useEffect(() => {
    if (board.orderResult === 'filled') sound('order')
    if (board.orderResult === 'unconfirmed') sound('warning')
  }, [board.orderResult, sound])

  function dismiss() {
    const prop = modal.current?.querySelector<HTMLElement>('.news-sheet, .pager-case')
    if (prop && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      if (prop.dataset.closing) return
      prop.dataset.closing = 'true'
      const paper = active === 'news'
      const exit = prop.animate([
        { transform: getComputedStyle(prop).transform, opacity: 1 },
        { transform: paper ? 'perspective(900px) rotateX(68deg) translateY(90px)' : 'translateY(90px)', opacity: 0 },
      ], { duration: 145, easing: 'ease-in', fill: 'forwards' })
      // 서버가 그 사이에 턴을 바꿨다면 새 팝업을 닫지 않는다.
      exit.onfinish = () => { if (prop.isConnected) closePanel() }
    } else closePanel()
  }

  function closePanel() {
    if (active === 'pager' && board.rumor) setPagerRead(turn)
    if (autoNews) {
      markRead(turn)
      if (solo && board.gameId) {
        try { sessionStorage.setItem('if97-solo-news', board.gameId + '/' + turn) }
        catch { /* 저장소가 차단돼도 현재 화면에서는 중복 표시하지 않는다. */ }
      }
    }
    open(null)
    sound(active === 'news' ? 'paper' : 'close')
  }

  // 차트 내부, 다른 버튼, 열린 대화상자는 각자의 동작만 처리한다.
  useEffect(() => {
    if (!detail || active) return
    function outside(event: MouseEvent) {
      if (document.querySelector('dialog[open]') || !(event.target instanceof Element)) return
      if (event.target.closest('dialog,button,input,select,.trading-room,.market-chart,.market-pick,.market-tools')) return
      expand(false)
      sound('close')
    }
    document.addEventListener('click', outside, true)
    return () => document.removeEventListener('click', outside, true)
  }, [detail, active, sound])

  function showSettings() {
    sound('confirm')
    setSettingsOpen(true)
    settings.current?.showModal()
    settings.current?.querySelector<HTMLButtonElement>('button.settings__row')?.focus()
  }

  function confirmExit() {
    sound('confirm')
    exitDialog.current?.showModal()
  }

  useEscape(() => {
    if (detail) {
      sound('close')
      expand(false)
    } else if (phase === 'FINISHED') onExit?.()
    else showSettings()
  })

  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (active || document.querySelector('dialog[open]') || e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLSelectElement) return
      if (e.key === 'Enter' && !detail && !(e.target instanceof HTMLButtonElement)) {
        sound('chart')
        expand(true)
      }
      if (e.key.startsWith('Arrow')) {
        e.preventDefault()
        sound()
        const step = grid && !detail && ['ArrowUp','ArrowDown'].includes(e.key) ? 3 : 1
        const delta = ['ArrowUp','ArrowLeft'].includes(e.key) ? -step : step
        const next = (index + delta + count) % count
        select(next)
        if (!detail) overview.current?.querySelectorAll<HTMLButtonElement>('[data-stock]')[next]?.focus()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [active, count, detail, grid, index, sound])

  function selectRange(weeks: ChartRange['weeks']) {
    sound()
    setRange({weeks})
    if (weeks === 'all' || weeks > 52) setCandles(false)
  }
  function change(delta: number) {
    sound()
    select(i => (i + delta + count) % count)
  }
  function showStock(i: number) {
    sound('chart')
    open(null)
    select(i)
    expand(true)
  }
  function showPanel(name: Panel) {
    if (name !== 'news') sound(name === 'pager' ? 'pager' : 'confirm')
    open(name)
  }
  const delisted = english ? 'Delisted' : '상장폐지'
  const notice = board.newlyDefaulted && <span className="delisting-notice" role="status">
    <span className="market-delisted">{delisted}</span>
    {board.newlyDefaulted.join(' · ')}
  </span>
  function movement(item:Board['stocks'][number]) {
    return item.defaulted
      ? <span className="market-delisted">{delisted}</span>
      : <span className={direction(item.change)}>{item.change}</span>
  }
  function trades(i: number) {
    const item = stocks[i]
    return <div className="market-trades">
      {(['buy','sell'] as const).map(side => {
        const available = orderLimit(side, cash, item)
        return <button key={side} className={'market-' + side}
          aria-label={item.name + ' ' + t(titles[side])} aria-haspopup="dialog"
          disabled={!available || board.syncing || board.orderResult === 'pending'}
          title={t(side === 'buy' ? '매수 가능' : '매도 가능') + ' ' + money(available) + shares}
          onClick={() => { select(i); showPanel(side) }}>{t(titles[side])}</button>
      })}
    </div>
  }

  const speedSwitch = onSpeed && board.speed && phase !== 'FINISHED' && <span className="market-speed"
    role="group" aria-label={english ? 'Game speed' : '게임 배속'} aria-busy={board.changingSpeed}>
    {([1,2] as const).map(value => <button key={value} type="button"
      aria-label={english ? value + 'x speed' : value + '배속'} aria-pressed={value === speed}
      aria-disabled={board.changingSpeed} onClick={() => {
        if (board.changingSpeed || value === speed) return
        sound()
        onSpeed(value)
      }}>×{value}</button>)}
  </span>
  return <>
    {music.audio}
    {/* 전체 화면의 useEscape가 열린 첫 dialog를 닫으므로 확인창을 설정창 앞에 둔다. */}
    {onExit && <dialog ref={exitDialog} className="market-exit" closedby="any"
      lang={english ? 'en' : 'ko'} aria-labelledby="exit-question"
      aria-describedby={exitNotice ? 'exit-notice' : undefined}
      onKeyDown={event => {
        if (event.key === 'Enter' && event.repeat) event.preventDefault()
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
        event.preventDefault()
        const buttons = event.currentTarget.querySelectorAll('button')
        buttons[event.key === 'ArrowLeft' ? 0 : 1].focus()
      }}>
      <h2 id="exit-question">{english ? 'Leave this game?' : '정말 나가겠습니까?'}</h2>
      {exitNotice && <p id="exit-notice">{exitNotice.replace('. ', '.\n')}</p>}
      <div>
        <button type="button" onClick={() => exitDialog.current?.close()}>{english ? 'No' : '아니오'}</button>
        <button type="button" onClick={onExit}>{english ? 'Yes' : '예'}</button>
      </div>
    </dialog>}
    <dialog ref={settings} className="market-settings" aria-labelledby="menu-heading" closedby="any"
      lang={english ? 'en' : 'ko'}
      onClose={() => { setSettingsOpen(false); sound('close') }}
      onClick={event => {
        if (event.target === event.currentTarget) event.currentTarget.close()
      }}>
      <MusicContext value={music.controls}>
        <SettingsPanel sound={sound} onBack={() => settings.current?.close()}
          onExit={onExit && confirmExit} exitNotice={exitNotice} />
      </MusicContext>
    </dialog>
    <main className="market" lang={english ? 'en' : 'ko'} data-scene={palette} data-speed={speed}>
      <div ref={sky} className="market-sky" data-sky={scene} aria-hidden="true">
        <div className="market-day"><i /><i /></div>
        <div className="market-evening"><i /></div>
        <div className="market-night"><SeoulNight speed={speed} active={scene==='night'} /></div>
      </div>
      <header>
        <h1><i aria-hidden="true" /><GameLogo /></h1>
        <span>{1996+turn}{t('년')}&emsp;<b>{String(turn).padStart(2,'0')}</b> / 10{t('턴')}</span>
        <button className="market-balance" onClick={() => showPanel('wallet')} title={rateLabel}>
          <span>{t('총자산')} <span className={direction(rate)}>{rate}</span></span>
          <strong className="market-total">{money(total)}{t('원')}</strong>
        </button>
        <button className="market-balance" onClick={() => showPanel('wallet')}>
          {t('현금')} <strong className="market-cash">{money(cash)}{t('원')}</strong>
        </button>
        <span className="market-time" title={solo && phase === 'PLAYBACK'
          ? (english ? 'Remaining game time' : '남은 게임 시간') : undefined}><Icon name="clock" />
          {phase === 'FINISHED' ? t('마감') : seconds === null ? t('제한 없음') : String(Math.floor(seconds / 60)).padStart(2,'0') + ':' + String(seconds % 60).padStart(2,'0')}
        </span>
        {speedSwitch}
        <button type="button" className="market-gear" aria-label={settingsLabel} title={settingsLabel}
          aria-haspopup="dialog" onClick={showSettings}>
          <Icon name="settings" />
        </button>
      </header>
      {effect === 'milestone' && <MilestoneBurst />}
      {active !== 'news' && notice}
      {board.speedError && !active && <small className="speed-error" role="alert">{t(board.speedError)}</small>}
      {!detail ? <div ref={overview} className={grid ? 'market-tiles' : 'market-list'} data-trading={trading} data-dense={count > 6}>
        {!grid && <div className="market-item market-columns">
          <div className="market-row">
            <span>{t('종목명')}</span><span>{phase === 'PLAYBACK' ? t('현재가') : t('거래가')}</span>
            <span>{firstQuotes ? t('업종') : phase === 'PLAYBACK' ? t('연초 대비') : t('연간 등락')}</span>
            <span>{firstQuotes ? t('부채 / 수출 비중') : t('최근 52주')}</span><span>{t('보유 수량')}</span>
          </div>
          {trading && <span>{t('주문')}</span>}
        </div>}
        {stocks.map((s,i) => <div key={s.name} className="market-item" data-selected={index===i} data-owned={s.held > 0}
          onFocus={() => select(i)} onPointerMove={() => { if (i !== index) { select(i); sound() } }}>
          <button data-stock="" className={grid ? 'market-tile' : 'market-row'} aria-current={index===i}
            onClick={() => showStock(i)}>
            <span className="market-company"><CompanyMark name={s.name} />{s.name}</span>
            <span className="market-quote" key={s.price}>{money(s.price)}{t('원')}</span>
            {firstQuotes ? <><span className="market-meta">{t(s.sector)}</span>
              <span className="market-meta">{grid && t('부채')+' '}{t(s.debt)} / {grid && t('수출')+' '}{t(s.exports)}</span></> : <>
              {movement(s)}
              <PriceChart bars={s.bars} candles={candles} mini={grid ? 'tile' : 'row'} />
            </>}
            {s.held > 0
              ? <span className="market-position">{t('보유')} {money(s.held)}{shares}</span>
              : <span className="market-meta">{grid ? '' : '–'}</span>}
          </button>
          {trading && trades(i)}
        </div>)}
        {firstQuotes && grid && <p className="market-hint">{t('거래 종료 후 주봉이 한 주씩 공개됩니다.')}</p>}
      </div> : <section className="market-detail" data-owned={stock.held > 0}>
        <div className="market-pick">
          <button onClick={() => change(-1)} aria-label={t('이전 종목')}>◀</button>
          <b className="market-company"><CompanyMark name={stock.name} />{stock.name}</b>
          <strong className="market-quote">{money(stock.price)}{t('원')}</strong>
          {movement(stock)}
          <button onClick={() => change(1)} aria-label={t('다음 종목')}>▶</button>
          {trading && trades(index)}
        </div>
        <div className="market-tools">
          <span>{t(stock.sector)}&emsp; {t('부채')} {t(stock.debt)}&emsp; {t('수출')} {t(stock.exports)}&emsp; <span className={stock.held > 0 ? 'market-position' : 'market-meta'}>{t('보유')} {money(stock.held)}{shares}</span></span>
          <div>
            <button className="market-average" aria-pressed={averages} onClick={() => { sound(); setAverages(!averages) }}>{t('이동평균')}</button>
            {([13,26,52,156,260,'all'] as const).map(weeks => <button key={weeks}
              aria-pressed={range.start === undefined && range.weeks === weeks} onClick={() => selectRange(weeks)}>
              {weeks === 'all' ? english ? 'All' : '전체' : weeks < 52 ? weeks + t('주') : weeks / 52 + (english ? 'y' : '년')}
            </button>)}
          </div>
        </div>
        {stock.bars.length === 0 ? <div className="market-empty">
          <span>{t('시작가')} {money(stock.price)}{t('원')}</span>
          {t('거래 종료 후 주봉이 한 주씩 공개됩니다.')}
        </div> : <PriceChart key={stock.name} bars={stock.bars} range={range} onRange={setRange} candles={candles} averages={averages} />}
      </section>}
      {board.table && board.seat !== undefined && onChat && phase !== 'FINISHED' &&
        <TradingRoom table={board.table} seat={board.seat} phase={phase} send={onChat} />}
      <footer>
        <div>
          <button onClick={() => showPanel('news')}><Icon name="news" />{t('뉴스')}</button>
          <button onClick={() => showPanel('pager')} className={unread ? 'pager-unread' : undefined}
            aria-description={unread ? t('새 소문 도착') : undefined}><Icon name="pager" />{t('삐삐')}</button>
          <button onClick={() => showPanel('wallet')}><Icon name="wallet" />{t('내 자산')}</button>
          {board.table && phase === 'PLAYBACK' && board.emergencySellsLeft !== undefined && onEmergencySell &&
            <button className="emergency-open" disabled={!week || !board.emergencySellsLeft || board.syncing || !stocks.some(s=>s.held && !s.defaulted)}
              onClick={() => showPanel('emergency')}>{t('긴급 매도')} {board.emergencySellsLeft}</button>}
        </div>
        {!detail && <div className="market-views" role="group" aria-label={t('종목 보기')}>
          {[false,true].map(tiles => <button key={String(tiles)} aria-pressed={grid===tiles}
            onClick={() => { sound('confirm'); useMenuSettings.setState({chartGrid:tiles}) }}>
            <Icon name={tiles ? 'grid' : 'list'} />{tiles ? count + t('분할') : t('목록')}
          </button>)}
        </div>}
        <div>
          <button onClick={() => { sound(); setCandles(!candles) }}>{candles ? t('선 차트') : t('봉 차트')}</button>
          {detail ? <button onClick={() => { sound('close'); expand(false) }}>◀ {t('전체 종목')}</button> :
            <button onClick={() => showStock(index)}>{trading ? t('차트 · 주문') : t('차트 확대')} ▶</button>}
        </div>
        {phase === 'NEWS' ? <span>{t('뉴스 확인 중')}</span> :
          phase === 'FINISHED' && onExit ? <button className="market-go" onClick={onExit}>{t('메인 메뉴')} ▶</button> :
          trading ? <button className="market-go" disabled={board.syncing || board.orderResult === 'pending'} onClick={() => { sound(); onPlay() }}>{seconds === null ? t('거래 종료') : board.ready ? t('준비 취소') : t('준비 완료')} ▶</button>
          : <span>{phase === 'FINISHED' ? t('거래 마감') : t('지켜보기')+' '+week+' / 52'+t('주')}</span>}
      </footer>
      <dialog ref={modal} closedby="any" aria-labelledby="market-panel-title"
        className={active === 'news' || active === 'pager' ? 'market-bulletin' : undefined}
        onCancel={e => { e.preventDefault(); dismiss() }}>
        {active === 'news' && notice}
        {active === 'news' ? <Newspaper key={turn} turn={turn} articles={board.articles}
          seconds={autoNews && !solo ? seconds : null} dismiss={dismiss} sound={sound} />
        : active === 'pager' ? <Pager key={turn} rumor={board.rumor} dismiss={dismiss} sound={sound} />
        : active && <>
          <div>
            <b id="market-panel-title" className="market-company">
              {ordering && trading && <><CompanyMark name={stock.name} />{stock.name} </>}
              <span className={active === 'buy' ? 'gain' : active === 'sell' ? 'loss' : ''}>{t(titles[active])}</span>
            </b>
            <button data-dismiss onClick={dismiss}>Esc&emsp;{t('닫기')}</button>
          </div>
          {active === 'emergency' && onEmergencySell && <EmergencySale board={board} sell={onEmergencySell} />}
          {active === 'wallet' && <>
            <div>{t('총자산')}<span className="market-total">{money(total)}{t('원')}</span></div>
            <div>{rateLabel}<span className={direction(rate)}>{rate}</span></div>
            <div>{t('현금')}<span className="market-cash">{money(cash)}{t('원')}</span></div>
            <div>{t('보유 주식 평가액')}<span className="market-held">{money(board.valuation)}{t('원')}</span></div>
            <section className="market-holdings">
              {stocks.map((s,i) => s.held > 0 && <button key={s.name} onClick={() => showStock(i)}>
                <span className="market-company"><CompanyMark name={s.name} />{s.name}{s.defaulted && <span className="market-delisted">{delisted}</span>}</span>
                <span className="market-held">{money(s.held)}{shares} ▶</span>
              </button>)}
            </section>
          </>}
          {(active === 'buy' || active === 'sell') &&
            <OrderForm side={active} board={board} index={index} onTrade={onTrade} sound={sound} />}
        </>}
      </dialog>
    </main>
  </>
}
