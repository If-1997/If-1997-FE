import { api } from '../../api/client.ts'

export type Period = 'MONTH' | 'YEAR' | 'ALL'
type Entry = {rank:number, nickname:string, bestAsset:number, achievedAt:number, returnRate:number}
export type Hall = {
  period:Period, month:string, currentMonth:string, entries:Entry[], participants:number,
  member:boolean, mine:Entry|null, topPercent:number|null
}
type Standing = {rank:number, participants:number}
export type SoloRanks = {
  month:string, monthly:Standing, yearly:Standing, allTime:Standing,
  monthlyRise:number, personalBest:boolean
}
const base = 'leaderboard?mode=SINGLE&view='
const validMonth = (value:string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
const validRank = (rank:number, total:number) => Number.isSafeInteger(rank) && rank > 0 && rank <= total
const validEntry = (row:Entry, total:number) => validRank(row.rank, total) &&
  typeof row.nickname === 'string' && Number.isSafeInteger(row.bestAsset) &&
  Number.isSafeInteger(row.achievedAt) && Number.isFinite(new Date(row.achievedAt).getTime()) &&
  Number.isFinite(row.returnRate)

export async function getHall(period:Period, month?:string) {
  const data = await api<Hall>(base + 'hall&period=' + period + (month ? '&month=' + encodeURIComponent(month) : ''))
  if (data.period !== period || !validMonth(data.month) || !validMonth(data.currentMonth) ||
      typeof data.member !== 'boolean' || !Number.isSafeInteger(data.participants) || data.participants < 0 ||
      !Array.isArray(data.entries) || data.entries.length !== Math.min(data.participants, 50) ||
      !data.entries.every(row => validEntry(row, data.participants)) ||
      (data.mine && (!data.member || !validEntry(data.mine, data.participants) || !Number.isFinite(data.topPercent)))) {
    throw new Error('Invalid solo leaderboard')
  }
  return data
}

export async function getSoloRanks(gameId:string) {
  const data = await api<SoloRanks|undefined>(base + 'result&gameId=' + encodeURIComponent(gameId))
  if (data === undefined) return // 204. 게임 결과를 아직 저장 중일 수 있다.
  if (!validMonth(data.month) || typeof data.personalBest !== 'boolean' ||
      !Number.isSafeInteger(data.monthlyRise) || data.monthlyRise < 0 ||
      ![data.monthly, data.yearly, data.allTime].every(s =>
        Number.isSafeInteger(s.participants) && validRank(s.rank, s.participants))) {
    throw new Error('Invalid solo result ranks')
  }
  return data
}

export function moveMonth(period:Period, month:string, delta:number) {
  const [year, m] = month.split('-').map(Number)
  const next = period === 'YEAR' ? Date.UTC(year + delta, 0) : Date.UTC(year, m - 1 + delta)
  return new Date(next).toISOString().slice(0, 7)
}

const seoulDate = new Intl.DateTimeFormat('ko-KR', {
  timeZone:'Asia/Seoul', year:'numeric', month:'2-digit', day:'2-digit',
})

export function achievedDate(ms:number, full:boolean) {
  return seoulDate.formatToParts(ms)
    .filter(part => part.type === 'month' || part.type === 'day' || (full && part.type === 'year'))
    .map(part => part.value).join('.')
}
