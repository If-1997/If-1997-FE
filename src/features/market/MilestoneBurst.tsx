import { useEffect, useRef } from 'react'
import { useMenuSettings } from '../../hooks/useMenuSettings'
import { useMenuSound } from '../../hooks/useMenuSound'
import './MilestoneBurst.css'

// 1280×720 게임 화면의 절반 해상도에 그려 불꽃과 반짝임의 픽셀 크기를 맞춘다.
function fireworks(canvas: HTMLCanvasElement, record: boolean) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const colors = ['#fff4ab','#ff7346','#ffbb49','#acffed']
  const stars = record ? [] : [[165,158,8],[205,194,5],[272,140,5],[368,199,7],[474,80,7],[453,169,5],[96,148,3],[528,189,3]]
  const bursts = record ? [[63,125,42,31,0],[559,63,33,29,.12],[84,60,16,18,.33]] : [[26,113,46,28,0],[615,108,49,27,.09],[611,219,21,14,.32],[25,236,18,13,.4]]
  const start = performance.now()
  let frame = 0
  const paint = (time: number) => {
    const seconds = Math.max(0, (time - start) / 1000)
    ctx.clearRect(0,0,640,360)
    for (const [x,y,radius,count,delay] of bursts) {
      const age = seconds - delay
      if (age <= 0 || age >= 1) continue
      for (let i = 0; i < count; i++) {
        const angle = i * 2 * Math.PI / count
        const distance = radius * (.8 + .2 * Math.sin(i * 13))
        for (let j = 0; j < 15; j++) {
          const t = age - j * .022
          if (t < 0) break
          const length = distance * (1 - (1-t)**3)
          ctx.globalAlpha = (1 - age**3) * (1 - j/15)
          ctx.fillStyle = j === 0 ? '#fffde0' : colors[i%4]
          ctx.fillRect(Math.round(x + Math.cos(angle)*length),
            Math.round(y + Math.sin(angle)*length + radius*t*t), j < 3 ? 2 : 1, 1)
        }
      }
    }
    ctx.globalAlpha = 1
    for (const [x,y,r] of stars) {
      const size = Math.round(r * (.65 + .35 * Math.sin(seconds * 12 + x)))
      ctx.fillStyle = '#fff7bb'
      ctx.shadowBlur = 8
      ctx.shadowColor = '#ffad00'
      ctx.fillRect(x-size,y,2*size+1,1)
      ctx.fillRect(x,y-size,1,2*size+1)
      ctx.fillRect(x-1,y-1,3,3)
      ctx.shadowBlur = 0
    }
    if (seconds < 1.5) frame = requestAnimationFrame(paint)
  }
  frame = requestAnimationFrame(paint)
  return () => cancelAnimationFrame(frame)
}

export function Fireworks({record = false}:{record?:boolean}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) return fireworks(canvas.current!, record)
  }, [record])
  return <canvas ref={canvas} width="640" height="360" aria-hidden="true" />
}

export default function MilestoneBurst() {
  const english = useMenuSettings(s => s.english)
  const sound = useMenuSound()
  const title = english ? '100M KRW!' : '1억 돌파!'
  useEffect(() => {
    const frame = requestAnimationFrame(() => sound('milestone'))
    return () => cancelAnimationFrame(frame)
  }, [sound])

  return <section role="status" className="milestone-burst">
    <svg aria-hidden="true" viewBox="0 0 185 132" shapeRendering="crispEdges">
      <path fill="#ff4b35" stroke="#460e26" strokeWidth="5" d="M4 129 L75 53 98 71 143 26 130 21 183 1 164 59 157 43 100 101 76 84 20 132 Z"/>
      <path fill="#ffad5e" d="M4 129 L75 53 98 71 143 26 130 21 183 1 178 8 144 22 151 25 98 80 75 62 Z"/>
    </svg>
    <span className="milestone-label">{english ? 'Total assets' : '총자산'}</span>
    <span className="milestone-gold">
      <span aria-hidden="true">{title}</span>
      <span>{title}</span>
    </span>
    <Fireworks />
  </section>
}
