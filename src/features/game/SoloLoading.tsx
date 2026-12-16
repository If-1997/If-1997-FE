import { useEffect, useEffectEvent, useState, type ReactNode } from 'react'
import { useMenuSettings } from '../../hooks/useMenuSettings'
import { useMenuSound } from '../../hooks/useMenuSound'
import SeoulNight from '../../components/SeoulNight'
import { useEscape } from '../../hooks/useFullscreen'
import GameLogo from '../../components/GameLogo'
import { money, startingCash } from '../../utils/format'
import './SoloLoading.css'

const korean = ['전산망에 접속하고 있습니다...', '투자자 정보 확인 완료', '증권 계좌 개설 완료']
const englishLines = ['Connecting to the network...', 'Investor verified', 'Trading account opened']

// 도입 연출 중에는 뉴스 읽기 시간이 줄어들지 않도록 마지막에 세션을 연다.
const cues = [
  ['connect', 310], ['verify', 1300], ['open', 2210],
  ['holder', 3120], ['cash', 3555], ['ready', 4140],
  ['fade', 5650], ['turn', 5950],
] as const

function TypedText({ text, active }: { text: string, active: boolean }) {
  const characters = Array.from(text)
  const [count, setCount] = useState(1)

  useEffect(() => {
    if (!active) return
    const start = performance.now()
    const timer = window.setInterval(() => {
      const visible = 1 + Math.floor((performance.now() - start) / 26)
      setCount(visible)
      if (visible >= characters.length) window.clearInterval(timer)
    }, 26)
    return () => window.clearInterval(timer)
  }, [active, characters.length])

  return (
    <span aria-hidden="true">
      {active ? characters.slice(0, count).join('') : text}
      {active && <i className="solo-caret" />}
    </span>
  )
}

type Preview = { resume?: { turn: number, totalAsset: number }, back: () => void }

function SoloLoading({ nickname, multiplayer, preview, resume = preview?.resume, children, onBack = preview?.back }: {
  nickname: string, multiplayer?: boolean, preview?: Preview, resume?: Preview['resume'], children?: ReactNode, onBack?: () => void
}) {
  const english = useMenuSettings(state => state.english)
  const scale = useMenuSettings(state => state.scale)
  const sound = useMenuSound()
  const lines = resume
    ? [english ? englishLines[0] : korean[0], english ? 'Account verified' : '기존 계좌 확인 완료',
      english ? `Turn ${resume.turn} loaded` : `${resume.turn}턴 거래 정보 복구 완료`]
    : english ? englishLines : korean
  const readyText = resume ? (english ? 'Resume trading' : '거래 재개') : (english ? 'Start trading' : '거래 시작')
  const [reduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [step, setStep] = useState(reduced ? cues.findIndex(([name]) => name === 'ready') : -1)
  const shown = cues.slice(0, step + 1).map(([name]) => name)
  const current = cues[step]?.[0]
  const cueSound = useEffectEvent((confirm: boolean) => sound(confirm))

  useEffect(() => {
    const timers = cues.map(([name, delay], index) => {
      if ((preview || multiplayer) && (name === 'fade' || name === 'turn')) return
      if (reduced && name !== 'turn') return
      return window.setTimeout(() => {
        setStep(index)
        if (!document.hidden && name !== 'fade' && name !== 'turn') cueSound(name === 'ready')
      }, reduced ? 3200 : delay)
    })
    return () => timers.forEach(timer => window.clearTimeout(timer))
  }, [reduced, preview, multiplayer])

  useEscape(onBack, !multiplayer && current !== 'turn')

  if (current === 'turn') return children

  return (
    <main
      className="solo-loading"
      lang={english ? 'en' : 'ko'}
      style={{ width: scale + 'vw', height: scale + 'dvh' }}
    >
      <SeoulNight />
      <div>
        <section className="solo-terminal" data-fade={current === 'fade'}>
          <h1>
            <i className="main-menu__trend" aria-hidden="true" />
            <GameLogo short /> {english ? 'Securities Network' : '증권 전산망'}
          </h1>
          <ol aria-live="polite">
            {lines.slice(0, step + 1).map((line, index) => (
              <li key={line} data-active={step === index}>
                <span className="solo-reader">{line}</span>
                <TypedText text={line} active={step === index} />
              </li>
            ))}
          </ol>
          {shown.includes('holder') && (
            <dl aria-live="polite">
              <dt>{english ? 'Holder' : '예금주'}</dt>
              <dd dir="auto">{nickname}</dd>
              {shown.includes('cash') && <>
                <dt>{resume ? (english ? 'Assets' : '총자산') : (english ? 'Cash' : '예수금')}</dt>
                <dd>{money(resume?.totalAsset ?? startingCash)}{english ? ' KRW' : '원'}</dd>
              </>}
            </dl>
          )}
          {shown.includes('ready') && (
            <div className="solo-ready" role="status">
              {readyText}<i className="solo-caret" />
            </div>
          )}
          {preview && <button className="solo-back" onClick={preview.back}>
            <kbd>ESC</kbd>{english ? 'Back to preview' : '미리보기로 돌아가기'}
          </button>}
        </section>
      </div>
    </main>
  )
}

export default SoloLoading
