import { useEffect, useEffectEvent, useRef } from 'react'
import skyline from '../assets/images/seoul-night.png'

const stars = [[581, 38], [606, 29], [391, 15], [570, 45], [592, 179], [88, 212], [332, 18]]

// 배경 원화와 같은 640 × 360 좌표계. 움직이는 빛만 투명 캔버스에 그린다.
function paintLights(ctx: CanvasRenderingContext2D, ms: number) {
  ctx.clearRect(0, 0, 640, 360)
  stars.forEach(([x, y], index) => {
    ctx.fillStyle = Math.sin(ms / 500 + index * 5) > 0.65 ? '#839ddb' : '#39569b'
    ctx.fillRect(x, y, 1, 1)
  })

  // 교량 위 양방향 차량과 한강의 반사광
  const distance = (ms * 0.022) % 640
  for (let i = 0; i < 35; i++) {
    const x = Math.floor(i * 349 + 640 + (i % 2 ? distance : -distance)) % 640
    ctx.fillStyle = i % 2 ? '#ff5866' : '#ffe3a1'
    ctx.fillRect(x, 309 + Math.round(x * 0.015), 2, 1)
  }
  for (let i = 0; i < 250; i++) {
    if (Math.sin(i + ms / 250) < 0.3) continue
    ctx.fillStyle = i % 3 ? '#9d6975' : '#f2b090'
    const x = (i * 26) % 640 + Math.round(Math.sin(i + ms / 380) * 5)
    ctx.fillRect(x, 329 + (i * 17) % 30, 1 + i % 4, 1)
  }

  // 남산 송신탑 꼭대기에서 세 겹의 전파를 보낸다.
  const phase = (ms % 1680) / 1680
  for (let wave = 0; wave < 3; wave++) {
    const age = phase - wave * 0.155
    if (age < 0 || age > 0.56) continue
    const radius = 6 + 42 * age
    ctx.fillStyle = '#9dbaff'
    ctx.globalAlpha = 0.8 * (1 - age / 0.56)
    for (let angle = -1; angle <= 1; angle += 0.025) {
      const x = Math.round(radius * Math.cos(angle))
      const y = Math.round(radius * Math.sin(angle))
      ctx.fillRect(548 - x, 146 + y, 1, 1)
      ctx.fillRect(548 + x, 146 + y, 1, 1)
    }
  }
  ctx.globalAlpha = 1
  ctx.fillStyle = '#ff5866'
  ctx.fillRect(547, 145, 3, 3)
  if (phase < 0.24) {
    ctx.fillStyle = '#ff586640'
    ctx.fillRect(545, 143, 7, 7)
    ctx.fillStyle = '#fff2cc'
    ctx.fillRect(548, 146, 1, 1)
  }
}

function SeoulNight({active = true, speed = 1}: {active?: boolean, speed?: 1|2}) {
  const elapsed = useEffectEvent((delta:number) => delta * speed)
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx || !active) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    let previous = -Infinity
    let time = 0
    function draw(ms: number) {
      if (ms - previous >= 48) {
        time = previous === -Infinity ? ms : time + elapsed(ms - previous)
        paintLights(ctx!, time)
        previous = ms
      }
      frame = requestAnimationFrame(draw)
    }
    function sync() {
      cancelAnimationFrame(frame)
      if (reduced.matches) ctx!.clearRect(0, 0, 640, 360)
      else frame = requestAnimationFrame(draw)
    }
    sync()
    reduced.addEventListener('change', sync)
    return () => {
      cancelAnimationFrame(frame)
      reduced.removeEventListener('change', sync)
    }
  }, [active])

  return (
    <div className="seoul-night" aria-hidden="true">
      <img src={skyline} width="640" height="360" alt="" />
      <canvas ref={canvas} width="640" height="360" />
    </div>
  )
}

export default SeoulNight
