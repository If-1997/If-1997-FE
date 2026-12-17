import type { ReactNode } from 'react'

// 16칸 격자의 픽셀 심벌. 번역이나 목록 순서와 관계없이 서버의 기업명에 연결한다.
const marks: Record<string, [string, ReactNode]> = {
  늘봄전자: ['#244eb5', <>
    <path fill="#99daff" d="M5 2h1v12H5zM8 2h1v12H8zM11 2h1v12h-1zM2 5h12v1H2zM2 8h12v1H2zM2 11h12v1H2z" />
    <path d="M4 4h9v9H4z" />
    <path fill="#102b79" d="M5 5h7v7H5z" />
    <path fill="#65f8da" d="M6 6h5v5H6z" />
    <path d="M6 6h3v1H7v2H6z" />
  </>],
  별빛자동차: ['#ae2247', <>
    <path fill="#ffd571" d="M12 1h1v2h2v1h-2v2h-1V4h-2V3h2z" />
    <path d="M2 8h1V7h1V5h6v1h1v1h1v1h2v1h1v3H1V9h1z" />
    <path fill="#522344" d="M5 6h2v2H4V7h1zM8 6h1v1h1v1H8zM3 11h3v3H3zM10 11h3v3h-3z" />
    <path fill="#ffd571" d="M12 9h3v1h-3zM4 12h1v1H4zM11 12h1v1h-1z" />
  </>],
  태산건설: ['#a24512', <>
    <path fill="#ffd166" d="M10 2h3v1h1v3h-1v1h-3V6H9V3h1z" />
    <path d="M1 12h1v-2h1V8h1V6h1V4h2v2h1v2h1v2h1v2h1v1H1z" />
    <path fill="#ffbd69" d="M9 11h1v-1h1V8h2v2h1v2h1v1h-5v-1H9z" />
    <path fill="#a24512" d="M4 12h1v-2h2v2h1v1H4z" />
  </>],
  다온은행: ['#006468', <>
    <path d="M2 5h2V4h2V3h1V2h2v1h1v1h2v1h2v1H2zM3 7h2v5H3zM7 7h2v5H7zM11 7h2v5h-2zM2 12h12v2H2z" />
    <path fill="#ffda75" d="M7 4h2v1H7zM2 13h12v1H2z" />
  </>],
  온누리텔레콤: ['#6539ac', <>
    <path d="M3 2h1v2H3v4h1v2H3V9H2V8H1V4h1V3h1zM12 2h1v1h1v1h1v4h-1v1h-1v1h-1V8h1V4h-1zM5 4h1v4H5V7H4V5h1zM10 4h1v1h1v2h-1v1h-1z" />
    <path fill="#86f4ff" d="M7 5h2v2H7zM7 8h2v2h1v2h1v2H9v-2H7v2H5v-2h1v-2h1z" />
  </>],
  푸른마트: ['#147338', <>
    <path fill="#ceff9b" d="M5 4h1V3h4v1h1v3h-1V5H9V4H7v1H6v2H5z" />
    <path d="M3 6h10v7h-1v1H4v-1H3z" />
    <path fill="#19864b" d="M5 8h2v1h1V8h1V7h3v2h-1v1h-1v1H9v2H8v-2H6v-1H5z" />
  </>],
  금별화학: ['#834080', <>
    <path d="M5 2h6v2h-1v3h1v2h1v1h1v2h1v2H2v-2h1v-2h1V9h1V7h1V4H5z" />
    <path fill="#401e62" d="M7 4h2v4h1v1H6V8h1z" />
    <path fill="#f8b355" d="M5 10h6v1h1v2H4v-2h1zM2 4h2v2H2zM12 6h2v2h-2z" />
  </>],
  한별조선: ['#19477e', <>
    <path fill="#ff9954" d="M7 2h2v3H7zM4 5h8v3H4z" />
    <path d="M5 4h6v1H5zM3 7h10v1h2v2h-1v1h-1v1H3v-1H2v-1H1V8h2z" />
    <path fill="#24578a" d="M5 8h2v2H5zM9 8h2v2H9z" />
    <path fill="#6deaff" d="M1 13h3v-1h3v1h3v-1h3v1h2v1H1z" />
  </>],
  새별증권: ['#8f2c30', <>
    <path fill="#ffb657" d="M2 11h3v3H2zM7 9h3v5H7zM12 7h2v7h-2z" />
    <path d="M1 8h2V6h2V4h2v2h2V4h2V3h-1V2h4v4h-1V5h-2v2H9v1H7V6H5v2H3v2H1z" />
  </>],
}

export default function CompanyMark({ name }: { name: string }) {
  const mark = marks[name]
  if (!mark) return null
  return <svg className="company-mark" viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true" fill="#fffbee">
    <rect width="16" height="16" fill={mark[0]} />
    <path d="M0 0h16v1H0z" opacity=".24" />
    <path d="M0 15h16v1H0z" fill="#031738" opacity=".35" />
    {mark[1]}
  </svg>
}
