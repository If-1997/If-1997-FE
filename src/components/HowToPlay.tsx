import { useRef, useState, type KeyboardEvent } from 'react'
import MenuHeader from './MenuHeader'
import { useMenuSettings } from '../hooks/useMenuSettings'
import './HowToPlay.css'

const korean = [
  {
    title: '1997년 12월, 서울',
    lines: [
      '외환위기가 닥친 겨울밤, 삐삐가 울린다.',
      '“너라면 지금 무슨 주식을 살래?”',
      '통장에 남은 돈은 1,000만 원.',
      '앞으로 10년, 이 돈을 얼마나 불릴 수 있을까?',
    ],
  },
  {
    title: '한 턴은 1년',
    steps: ['읽기', '사고팔기', '지켜보기'],
    lines: [
      '뉴스와 비밀 소문을 확인해요.',
      '연초 가격으로 주식을 사고팔아요.',
      '52주간의 주가 변화를 지켜봐요.',
      '올해 마지막 주의 종가로 내년 거래를 시작해요.',
    ],
  },
  {
    title: '10년 뒤, 결산의 날',
    lines: [
      '남은 현금과 보유 주식의 가치를 더해요.',
      '처음 받은 1,000만 원을 지켰다면 생존!',
      '함께 할 땐 최종 자산이 가장 많은 사람이 1위.',
      '다음 판에는 어떤 업종이 뜰까요?',
    ],
  },
]

const englishPages = [
  {
    title: 'Seoul, December 1997',
    lines: [
      'A currency crisis hits. Your pager beeps.',
      '“Which stock would you buy tonight?”',
      'You have 10 million won in the bank.',
      'How much will you have in ten years?',
    ],
  },
  {
    title: 'One turn, one year',
    steps: ['Read', 'Trade', 'Watch'],
    lines: [
      'Check the news and your private tip.',
      'Buy or sell at the opening price.',
      'Follow prices for 52 weeks.',
      'The final close sets next year’s price.',
    ],
  },
  {
    title: 'Ten years later',
    lines: [
      'Add your cash and the value of your shares.',
      'Keep at least 10 million won to survive!',
      'In multiplayer, the highest total wins.',
      'In a new game, other industries may rise.',
    ],
  },
]

type Props = {
  onBack: () => void
  sound: (confirm?: boolean) => void
}

function HowToPlay({ onBack, sound }: Props) {
  const english = useMenuSettings(state => state.english)
  const pages = english ? englishPages : korean
  const [page, setPage] = useState(0)
  const { title, lines, steps } = pages[page]
  const forward = useRef<HTMLButtonElement>(null)
  const last = page === pages.length - 1

  function turn(step: number) {
    const next = page + step
    if (next < 0 || next >= pages.length) return
    sound()
    setPage(next)
    if (next === 0) forward.current?.focus()
  }

  function handleKey(event: KeyboardEvent<HTMLElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return
    if (event.repeat && ['Enter', ' '].includes(event.key)) {
      event.preventDefault()
      return
    }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      turn(event.key === 'ArrowLeft' ? -1 : 1)
    }
  }

  return (
    <div className="title-screen__display">
      <section className="main-menu guide" aria-labelledby="menu-heading" onKeyDown={handleKey}>
        <MenuHeader>{english ? 'HOW TO PLAY' : '게임 방법'}</MenuHeader>
        <div aria-live="polite" aria-atomic="true">
          <article key={page} className="guide__page">
            <div className="guide__chapter">
              <h2>{title}</h2>
              <span>0{page + 1} / 0{pages.length}</span>
            </div>
            {lines.map((line, index) => (
              <p key={line}>
                {steps?.[index] && <strong>{steps[index]}</strong>}
                {line}
              </p>
            ))}
          </article>
        </div>
        <footer className="guide__footer">
          <button type="button" onClick={onBack}><kbd>ESC</kbd>{english ? 'Menu' : '메뉴'}</button>
          <button type="button" disabled={!page} onClick={() => turn(-1)}>
            ← {english ? 'Prev' : '이전'}
          </button>
          <button type="button" ref={forward} autoFocus onClick={() => last ? onBack() : turn(1)}>
            {last ? (english ? 'Done' : '확인') : (english ? 'Next →' : '다음 →')}
          </button>
        </footer>
      </section>
    </div>
  )
}

export default HowToPlay
