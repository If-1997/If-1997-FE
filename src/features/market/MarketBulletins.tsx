import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useMarketText } from '../../hooks/useMarketText'
import type { useMenuSound } from '../../hooks/useMenuSound'
import type { Board } from '../game/types'
import './MarketBulletins.css'

type Controls = { dismiss: () => void, sound: ReturnType<typeof useMenuSound> }

// 고정된 지면과 액정 안에서 실제 글꼴로 줄바꿈을 측정한다. 게임 화면 배율은 상위 dialog에서 적용한다.
function FittedText({ children, max, stamp }: { children: string, max: number, stamp?: string }) {
  const box = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const el = box.current!
    function fit() {
      if (!el.clientWidth) return
      let low = 16, high = max
      while (low < high) {
        const size = Math.ceil((low + high) / 2)
        el.style.fontSize = size + 'px'
        if (el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth) high = size - 1
        else low = size
      }
      el.style.fontSize = low + 'px'
    }
    const observer = new ResizeObserver(fit)
    observer.observe(el)
    document.fonts.addEventListener('loadingdone', fit)
    fit()
    return () => {
      observer.disconnect()
      document.fonts.removeEventListener('loadingdone', fit)
    }
  }, [children, max, stamp])
  return <span className="bulletin-copy" ref={box}>
    {stamp && <span className="news-stamp">{stamp}</span>}{children}
  </span>
}

function CloseButton({ dismiss, label }: { dismiss: () => void, label: string }) {
  return <button data-dismiss onClick={dismiss}><kbd>ESC</kbd> {label}</button>
}

type PaperProps = Controls & Pick<Board, 'turn' | 'articles' | 'seconds'>

export function Newspaper({ turn, articles, seconds, dismiss, sound }: PaperProps) {
  const t = useMarketText()
  const [index, select] = useState(0)
  const [expanded, expand] = useState(false)
  const page = index < articles.length ? index : 0
  const article = articles[page]
  const lead = useRef<HTMLButtonElement>(null)
  const headline = article?.headline ?? t('아직 발행된 기사가 없습니다.')
  const breaking = /^\[(긴급|속보)\]\s*/.exec(headline)
  const year = 1996 + turn
  const detail = expanded ? article?.body : undefined

  useEffect(() => { sound('paper') }, [page, expanded, sound])

  function read(i: number) {
    select(i)
    expand(Boolean(articles[i]?.body))
    lead.current?.focus({preventScroll:true})
  }

  function flip(step: number) {
    if (articles.length > 1) select((page + step + articles.length) % articles.length)
  }

  return <section className="newspaper" onKeyDown={e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    flip(e.key === 'ArrowRight' ? 1 : -1)
  }}>
    <span className="bulletin-title" id="market-panel-title">{year}{t('년')} {t('올해의 뉴스')}</span>
    <article className="news-sheet">
      <span className="news-date">{year}{t('년')}</span>
      <span className="news-issue">{t('제')}{turn}{t('호')}</span>
      <section className="news-print" aria-live="polite">
        <span key={page + '-' + expanded} className="news-curl" aria-hidden="true" />
        <button ref={lead} className="news-lead" disabled={!article?.body}
          aria-expanded={Boolean(detail)} onClick={() => expand(!expanded)}>
          <FittedText max={50} stamp={breaking ? t('긴급속보') : undefined}>{headline.slice(breaking?.[0].length ?? 0)}</FittedText>
        </button>
        {detail ? <section className="news-body" key={page}><FittedText max={24}>{detail}</FittedText></section>
          : articles.length > 1 && <section className="news-others">
            {articles.map((item, i) => i !== page && <button className="news-secondary" key={i} onClick={() => read(i)}>
              <FittedText max={articles.length > 2 ? 25 : 31}>{item.headline}</FittedText>
            </button>)}
          </section>}
      </section>
      {articles.length > 1 && <button className="news-corner" aria-label={t('신문 넘기기')} onClick={() => flip(1)} />}
    </article>
    <nav className="bulletin-actions">
      <span>{seconds !== null && <span className="news-countdown">{seconds}{t('초')}</span>}
        {article?.body && <button onClick={() => expand(!expanded)}>
          {detail ? t('지면 보기') : t('본문 보기')}
        </button>}
      </span>
      {articles.length > 1 && <span className="news-pages">
        <button aria-label={t('이전 기사')} onClick={() => flip(-1)}>◀</button>
        {page + 1} / {articles.length}
        <button aria-label={t('다음 기사')} onClick={() => flip(1)}>▶</button>
      </span>}
      <CloseButton dismiss={dismiss} label={t('접기')} />
    </nav>
  </section>
}

export function Pager({ rumor, dismiss, sound }: Controls & Pick<Board,'rumor'>) {
  const [contrast, toggle] = useState(false)
  const [replay, repeat] = useState(0)
  const t = useMarketText()
  return <section className="pager">
    <span className="bulletin-title" id="market-panel-title">{t('삐삐 · 비밀 소문')}</span>
    <section className="pager-case" data-contrast={contrast}>
      <span className="pager-lcd" aria-live="polite" key={rumor + ':' + replay}>
        <FittedText max={36}>{rumor || t('수신된 소문이 없습니다.')}</FittedText>
      </span>
      <button className="pager-mode" aria-label={t('액정 대비 전환')} aria-pressed={contrast}
        onClick={() => { toggle(!contrast); sound() }} />
      <button className="pager-read" aria-label={t('다시 읽기')}
        onClick={() => { repeat(replay + 1); sound('pager') }} />
      <button className="pager-power" aria-label={t('삐삐 끄기')} onClick={dismiss} />
    </section>
    <nav className="bulletin-actions"><CloseButton dismiss={dismiss} label={t('닫기')} /></nav>
  </section>
}
