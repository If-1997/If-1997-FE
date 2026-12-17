// 운영체제 배율이 이미 적용된 CSS 픽셀로 무대와 최상위 dialog의 배율을 함께 정한다.
export function observeMarketScale(stage:HTMLElement, target = stage) {
  function resize() {
    const {width, height} = stage.getBoundingClientRect()
    target.style.setProperty('--market-scale', String(Math.min(width / 1280, height / 720)))
  }
  resize()
  const observer = new ResizeObserver(resize)
  observer.observe(stage)
  return () => observer.disconnect()
}
