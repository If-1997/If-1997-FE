// start를 생략한 구간은 새 주봉을 따라간다. 과거를 탐색할 때만 시작 위치를 고정한다.
export type ChartRange = { weeks: number | 'all', start?: number }

export function visibleRange(total: number, range: ChartRange) {
  const count = range.weeks === 'all' ? total : Math.min(total, range.weeks)
  const latest = total - count
  return { start: Math.max(0, Math.min(range.start ?? latest, latest)), count }
}

export function panRange(total: number, weeks: number, start: number): ChartRange {
  const offset = Math.max(0, Math.round(start))
  return offset >= total - weeks ? { weeks } : { weeks, start: offset }
}

export function zoomRange(total: number, range: ChartRange, anchor: number, zoomIn: boolean): ChartRange {
  const { start, count } = visibleRange(total, range)
  const weeks = Math.max(13, Math.round(count * (zoomIn ? 0.8 : 1.25)))
  if (weeks >= total) return zoomIn ? range : { weeks: 'all' }
  return panRange(total, weeks, start + (count - weeks) * anchor)
}
