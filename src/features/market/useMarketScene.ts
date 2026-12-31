import { useEffect, useRef, useState } from 'react'
import type { Board } from '../game/types'

export type Scene = 'river' | 'sunset' | 'rail' | 'night'

// 배경은 공개된 주차에만 맞춘다. 다음 턴의 매매 시간은 다시 낮이다.
export function marketScene({phase, week}: Pick<Board, 'phase' | 'week'>) {
  if (phase === 'FINISHED') return 'night'
  if (phase !== 'PLAYBACK' || week < 18) return 'river'
  return week < 36 ? 'sunset' : 'night'
}

export function useMarketScene(scene: Scene, speed: number) {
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
  return {sky, palette}
}
