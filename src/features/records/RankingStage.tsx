import type { ReactNode } from 'react'
import GameLogo from '../../components/GameLogo'
import SeoulNight from '../../components/SeoulNight'
import '../market/MarketBoard.css'
import './RankingStage.css'

export function RankingStage({children}:{children:ReactNode}) {
  return <div className="market ranking-stage" data-scene="night">
    <div className="market-sky" data-sky="night"><div className="market-night"><SeoulNight /></div></div>
    <h1><i /><GameLogo /></h1>
    {children}
  </div>
}

export function Trophy() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" shapeRendering="crispEdges">
    <path fill="#df872c" d="M5 2h14v2h4v7h-2v2h-4v1h-2v2h-2v3h4v2h2v2H5v-2h2v-2h4v-3H9v-2H7v-1H3v-2H1V4h4z"/>
    <path fill="#ffdb70" d="M5 2h14v8h-2v2h-2v2H9v-2H7v-2H5zM1 4h4v2H3v4H1zm18 0h4v6h-2V6h-2zm-8 11h2v5h-2zM7 19h10v2H7z"/>
    <path fill="#11234a" d="M3 6h2v4H3zm16 0h2v4h-2zM5 21h14v2H5z"/>
    <path fill="#fff4bc" d="M5 2h14v2H5zm2 3h2v5H7zM5 21h14v1H5z"/>
    <path fill="#f99732" d="M12 5h2v6h-2V8h-1V6h1zm-1 6h4v1h-4z"/>
  </svg>
}

export function Spark() {
  return <svg aria-hidden="true" className="rank-spark" viewBox="0 0 12 12" shapeRendering="crispEdges">
    <path fill="currentColor" d="M5 0h2v3h1v1h1v1h3v2H9v1H8v1H7v3H5V9H4V8H3V7H0V5h3V4h1V3h1z"/>
  </svg>
}

export function Laurel() {
  return <svg aria-hidden="true" viewBox="0 0 26 54" shapeRendering="crispEdges" fill="currentColor">
    <path d="M6 6Q6 35 23 52" fill="none" stroke="currentColor" strokeWidth="1.5"/>
    {[0,1,2,3,4,5,6,7].map(i => {
      const t = (i + .5)/8
      return <path key={i} transform={`translate(${6+17*t*t} ${6+46*t}) rotate(${-i*5})`}
        d="M0 0L-4 -5V-9L-1 -6L1 -1L3 -6L7 -8L6 -4L1 0Z" />
    })}
  </svg>
}
