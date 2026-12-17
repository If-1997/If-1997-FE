import { useEffect, useRef } from 'react'
import { useMenuSound } from '../../hooks/useMenuSound'
import { money } from '../../utils/format'
import { outcomeLabel } from './results'
import './Bankruptcy.css'

type Props = {asset: number, english: boolean, onContinue: () => void}

export default function Bankruptcy({asset, english, onContinue}: Props) {
  const rain = useRef<HTMLCanvasElement>(null)
  const stamp = useRef<HTMLHeadingElement>(null)
  const sound = useMenuSound()
  useEffect(() => {
    // 원화에 쓰이는 고정 패턴이다. 게임 시세나 결과와 무관하다.
    let seed = 997
    const sample = () => (seed = seed * 16807 % 2147483647) / 2147483647
    const mask = document.createElement('canvas')
    mask.width = 452
    mask.height = 258
    const ink = mask.getContext('2d')
    if (ink) {
      ink.fillRect(0, 0, mask.width, mask.height)
      for (let i = 0; i < 8200; i++) {
        const size = sample() < .94 ? 1 : 2 + sample()*2
        ink.clearRect(sample()*452, sample()*258, size, size)
      }
      stamp.current!.style.maskImage = 'url(' + mask.toDataURL() + ')'
    }
    // 한 장을 두 번 이어 그려 CSS로 움직인다. 결과를 기다리는 동안 매 프레임 다시 그리지 않는다.
    const ctx = rain.current!.getContext('2d')
    if (ctx) {
      ctx.clearRect(0, 0, 640, 720)
      ctx.fillStyle = '#95bcf5'
      for (let i = 0; i < 240; i++) {
        const x = Math.floor(sample()*640), y = Math.floor(sample()*360)
        const length = 2 + Math.floor(sample()*9)
        const opacity = .08 + sample()*.38
        for (let j = 0; j < length; j++) {
          ctx.globalAlpha = opacity * (j+1)/length
          const row = (y+j)%360
          ctx.fillRect(x-Math.floor(j/3),row,1,1)
          ctx.fillRect(x-Math.floor(j/3),row+360,1,1)
        }
      }
    }
    const frame = requestAnimationFrame(() => sound('bankruptcy'))
    return () => cancelAnimationFrame(frame)
  }, [sound])

  return <>
    <canvas width="640" height="720" ref={rain} aria-hidden="true" />
    <h2 id="closing-title" ref={stamp}>{outcomeLabel('BANKRUPT', english)}</h2>
    <div className="bankruptcy-assets">{english ? 'Final assets' : '최종 총자산'}
      <span>{money(asset)}{english ? ' KRW' : '원'}</span>
    </div>
    <button onClick={onContinue}><kbd>ENTER</kbd>{english ? 'View results' : '결과 보기'}</button>
  </>
}
